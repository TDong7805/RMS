package com.rms.storage;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.Set;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * Ảnh thu nhỏ: GET /anh-nho/{rộng}/{thư mục}/{file} — bản nhỏ của /uploads/{thư mục}/{file} để thẻ món, danh sách… không
 * phải tải ảnh gốc 1200px (~150 KB) cho một ô 44–300px (trang gọi món QR từng tải 2–6 MB ảnh trên điện thoại).
 * <ul>
 *   <li>Chỉ các cỡ {@link #WIDTHS} và các thư mục ảnh công khai {@link #FOLDERS} (không bao giờ ảnh chấm công / khuôn mặt).</li>
 *   <li>Tạo lần đầu rồi lưu đệm trong {@code <thư mục tải lên>/.anh-nho/}; file gốc không bao giờ bị ghi đè (tên UUID) nên
 *       trình duyệt được cache 1 năm như /uploads. Xóa thư mục đệm lúc nào cũng được — sẽ tạo lại.</li>
 *   <li>Lỗi đọc ảnh gốc (file hỏng, đã xóa) → 404; giao diện tự quay về ảnh gốc / ô trống.</li>
 *   <li>Khởi động xong thì tạo sẵn (luồng nền) bản 160 / 480 của ảnh thực đơn, để khách đầu tiên không phải chờ ~0,4 s mỗi ảnh.</li>
 * </ul>
 */
@RestController
public class ThumbnailController {
    private static final Logger log = LoggerFactory.getLogger(ThumbnailController.class);
    static final Set<Integer> WIDTHS = Set.of(160, 480, 960);
    static final Set<String> FOLDERS = Set.of("dishes", "categories", "groups", "sets", "website", "restaurant", "posts");
    private static final Pattern FILE = Pattern.compile("^[a-z0-9-]+\\.(jpg|jpeg|png|webp)$");
    private static final CacheControl YEAR = CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable();

    private final StorageService storage;
    private final Path cacheRoot;

    public ThumbnailController(StorageService storage, @Value("${rms.storage.local-dir:uploads}") String dir) {
        this.storage = storage;
        this.cacheRoot = Path.of(dir).toAbsolutePath().normalize().resolve(".anh-nho");
    }

    @GetMapping("/anh-nho/{width}/{folder}/{file}")
    public ResponseEntity<Resource> thumbnail(@PathVariable int width, @PathVariable String folder, @PathVariable String file) {
        if (!WIDTHS.contains(width) || !FOLDERS.contains(folder) || !FILE.matcher(file).matches()) {
            return ResponseEntity.notFound().build();
        }
        Path cached = ensure(width, folder, file);
        if (cached == null) return ResponseEntity.notFound().build();
        MediaType type = cached.toString().endsWith(".png") ? MediaType.IMAGE_PNG : MediaType.IMAGE_JPEG;
        return ResponseEntity.ok().cacheControl(YEAR).contentType(type).body(new FileSystemResource(cached));
    }

    /** File ảnh thu nhỏ đã lưu đệm (tạo nếu chưa có); null nếu không có / không đọc được ảnh gốc. */
    private Path ensure(int width, String folder, String file) {
        Path dir = cacheRoot.resolve(String.valueOf(width)).resolve(folder);
        String base = file.substring(0, file.lastIndexOf('.'));
        Path jpg = dir.resolve(base + ".jpg"), png = dir.resolve(base + ".png");
        if (Files.isRegularFile(jpg)) return jpg;
        if (Files.isRegularFile(png)) return png;
        byte[] source = storage.read(folder + "/" + file);
        if (source == null) return null;
        try {
            ImageProcessor.Image img = ImageProcessor.thumbnail(source, width);
            Path cached = dir.resolve(base + "." + img.extension());
            Files.createDirectories(dir);
            // Ghi ra file tạm rồi đổi tên: hai yêu cầu cùng lúc không đọc phải file ghi dở.
            Path tmp = Files.createTempFile(dir, base, ".tmp");
            Files.write(tmp, img.content());
            Files.move(tmp, cached, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            return cached;
        } catch (IOException | RuntimeException e) {
            log.warn("Không tạo được ảnh thu nhỏ {}/{} ({}px): {}", folder, file, width, e.getMessage());
            return null;
        }
    }

    @EventListener(ApplicationReadyEvent.class)
    public void warmUp() {
        Thread t = new Thread(() -> {
            int n = 0;
            for (String key : storage.keys()) {
                int slash = key.indexOf('/');
                String folder = key.substring(0, slash), file = key.substring(slash + 1);
                if (!Set.of("dishes", "categories", "groups", "sets").contains(folder) || !FILE.matcher(file).matches()) continue;
                for (int w : new int[] {160, 480}) if (ensure(w, folder, file) != null) n++;
            }
            if (n > 0) log.info("Ảnh thu nhỏ thực đơn sẵn sàng ({} file)", n);
        }, "anh-nho-tao-san");
        t.setDaemon(true);
        t.setPriority(Thread.MIN_PRIORITY);
        t.start();
    }
}
