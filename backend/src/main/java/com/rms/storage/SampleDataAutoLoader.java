package com.rms.storage;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import org.flywaydb.core.Flyway;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * CHỈ MÔI TRƯỜNG DEV — tự nạp bộ dữ liệu mẫu 2 tháng ({@code backend/database/mau-2-thang/nap-mau.mjs}) một lần,
 * ngay sau khi Flyway tạo CSDL mới (bàn giao mục 3, 14/12/2026). Người tải code về chạy backend là có số liệu tới hôm nay,
 * không phải nhớ thêm lệnh nạp.
 *
 * Chỉ chạy khi đủ cả 4 điều kiện:
 *  - profile dev (bản chạy thật không bao giờ có lớp này);
 *  - lúc Flyway bắt đầu, CSDL <b>không có bảng nào</b>. rms_db cũ tạo từ file SQL trước khi dùng Flyway cũng "chưa có lịch sử
 *    Flyway" nhưng đã có dữ liệu, nên phải đếm bảng chứ không chỉ xem lịch sử;
 *  - tên CSDL không bắt đầu bằng {@code rms_test}: bộ test API dựa vào dữ liệu mẫu cũ (số món, mã kế tiếp, bàn trống);
 *  - {@code rms.mau-2-thang.tu-nap} khác false.
 *
 * Máy không có Node.js, hoặc lệnh nạp lỗi: chỉ ghi cảnh báo kèm lệnh chạy tay, backend vẫn chạy với dữ liệu mẫu cũ.
 * Lệnh nạp đọc mật khẩu MySQL từ backend/.env.properties như khi chạy tay.
 */
@Configuration(proxyBeanMethods = false)
@Profile("dev")
public class SampleDataAutoLoader {
    private static final Logger log = LoggerFactory.getLogger(SampleDataAutoLoader.class);
    private static final String MANUAL = "node backend/database/mau-2-thang/nap-mau.mjs --db ";

    /** CSDL trống lúc Flyway bắt đầu (ghi trong lúc migrate, đọc ở bước khởi động sau đó). */
    private volatile boolean emptyBeforeMigrate;

    @Bean
    FlywayMigrationStrategy rmsFlywayMigrationStrategy() {
        return flyway -> {
            emptyBeforeMigrate = countTables(flyway) == 0;
            flyway.migrate();
        };
    }

    @Bean
    @Order(100)
    ApplicationRunner sampleDataRunner(JdbcClient jdbc, @Value("${rms.mau-2-thang.tu-nap:true}") boolean enabled,
                                       @Value("${rms.mau-2-thang.script:}") String configuredScript) {
        return args -> {
            if (!emptyBeforeMigrate) return;
            String db = jdbc.sql("SELECT DATABASE()").query(String.class).single();
            if (!enabled) {
                log.info("CSDL {} mới tạo — không tự nạp mẫu 2 tháng (rms.mau-2-thang.tu-nap=false).", db);
                return;
            }
            if (db.startsWith("rms_test")) {
                log.info("CSDL kiểm thử {} — giữ dữ liệu mẫu cũ cho bộ test API, không nạp mẫu 2 tháng.", db);
                return;
            }
            Optional<Path> script = locate(configuredScript);
            if (script.isEmpty()) {
                log.warn("CSDL {} mới tạo nhưng không thấy database/mau-2-thang/nap-mau.mjs — bỏ qua nạp mẫu 2 tháng.", db);
                return;
            }
            load(script.get(), db);
        };
    }

    private static int countTables(Flyway flyway) {
        try (Connection c = flyway.getConfiguration().getDataSource().getConnection();
             Statement st = c.createStatement();
             ResultSet rs = st.executeQuery("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()")) {
            return rs.next() ? rs.getInt(1) : 0;
        } catch (Exception e) {
            // Không đọc được thì coi như CSDL đã có dữ liệu: thà không nạp còn hơn xóa nhầm đơn của ai đó.
            log.warn("Không đếm được bảng trước khi migrate — không tự nạp mẫu 2 tháng: {}", e.getMessage());
            return -1;
        }
    }

    private static Optional<Path> locate(String configured) {
        List<Path> candidates = configured.isBlank()
            ? List.of(Path.of("database", "mau-2-thang", "nap-mau.mjs"), Path.of("backend", "database", "mau-2-thang", "nap-mau.mjs"))
            : List.of(Path.of(configured));
        return candidates.stream().filter(Files::isRegularFile).findFirst();
    }

    private static void load(Path script, String db) {
        log.info("CSDL {} mới tạo — đang nạp dữ liệu mẫu 2 tháng tới hôm nay (khoảng 1 phút)...", db);
        // --yes: CSDL vừa tạo, không cần hỏi lại (với rms_db lệnh vẫn tự sao lưu vào backend/backups trước khi nạp).
        ProcessBuilder pb = new ProcessBuilder("node", script.toAbsolutePath().toString(), "--db", db, "--yes")
            .directory(script.toAbsolutePath().getParent().toFile())
            .redirectErrorStream(true);
        try {
            Process p = pb.start();
            try (BufferedReader out = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = out.readLine()) != null) log.info("[mẫu 2 tháng] {}", line);
            }
            if (!p.waitFor(10, TimeUnit.MINUTES)) {
                p.destroyForcibly();
                log.warn("Nạp mẫu 2 tháng quá 10 phút, đã dừng. Chạy tay: {}{}", MANUAL, db);
            } else if (p.exitValue() != 0) {
                log.warn("Nạp mẫu 2 tháng lỗi (mã {}), CSDL vẫn dùng dữ liệu mẫu cũ. Chạy tay: {}{}", p.exitValue(), MANUAL, db);
            }
        } catch (IOException e) {
            log.warn("Không chạy được Node.js ({}) — CSDL vẫn dùng dữ liệu mẫu cũ. Cài Node 18+ rồi chạy tay: {}{}",
                e.getMessage(), MANUAL, db);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
