package com.rms.common;

import com.fasterxml.jackson.databind.exc.MismatchedInputException;
import java.io.IOException;
import java.util.Map;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * Chuẩn hóa mọi lỗi thành {"message": "...", "fields": {...}}:
 * 422 = lỗi theo trường; 404/409/400 = lỗi nghiệp vụ; 500 = lỗi hệ thống (không lộ chi tiết).
 */
@RestControllerAdvice
public class GlobalExceptionHandler {
    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    public record ErrorBody(String message, Map<String, String> fields) {}

    /** Client ngắt kết nối: ClientAbortException (Tomcat), AsyncRequestNotUsableException (Spring) hoặc IOException "aborted/reset/broken pipe". */
    static boolean clientGone(Throwable e) {
        for (Throwable t = e; t != null; t = t.getCause() == t ? null : t.getCause()) {
            String name = t.getClass().getSimpleName();
            if (name.equals("ClientAbortException") || name.equals("AsyncRequestNotUsableException")) return true;
            if (t instanceof IOException) {
                String m = String.valueOf(t.getMessage()).toLowerCase();
                if (m.contains("aborted") || m.contains("broken pipe") || m.contains("connection reset")) return true;
            }
        }
        return false;
    }

    @ExceptionHandler(ValidationException.class)
    ResponseEntity<ErrorBody> validation(ValidationException e) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY).body(new ErrorBody(e.getMessage(), e.fields()));
    }

    @ExceptionHandler(BusinessException.class)
    ResponseEntity<ErrorBody> business(BusinessException e) {
        return ResponseEntity.status(e.status()).body(new ErrorBody(e.getMessage(), Map.of()));
    }

    /** KT-11: giá trị sai kiểu trong JSON (vd. số lượng 1.5 cho ô số nguyên) → 422 tại đúng ô (items.0.qty). */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ErrorBody> unreadable(HttpMessageNotReadableException e) {
        if (e.getCause() instanceof MismatchedInputException m && !m.getPath().isEmpty()) {
            String field = m.getPath().stream()
                .map(r -> r.getFieldName() != null ? r.getFieldName() : String.valueOf(r.getIndex()))
                .collect(Collectors.joining("."));
            boolean integer = m.getTargetType() != null && (m.getTargetType() == Integer.class || m.getTargetType() == Long.class
                || m.getTargetType() == int.class || m.getTargetType() == long.class);
            String msg = integer ? "Vui lòng nhập số nguyên" : "Giá trị không hợp lệ";
            return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY).body(new ErrorBody(msg, Map.of(field, msg)));
        }
        return ResponseEntity.badRequest().body(new ErrorBody("Yêu cầu không hợp lệ", Map.of()));
    }

    @ExceptionHandler({
        MethodArgumentNotValidException.class,
        MethodArgumentTypeMismatchException.class,
        MissingServletRequestParameterException.class
    })
    ResponseEntity<ErrorBody> badRequest(Exception e) {
        return ResponseEntity.badRequest().body(new ErrorBody("Yêu cầu không hợp lệ", Map.of()));
    }

    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    ResponseEntity<ErrorBody> tooLarge(Exception e) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
            .body(new ErrorBody("File quá lớn", Map.of("file", "File quá dung lượng cho phép")));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    ResponseEntity<ErrorBody> noResource(NoResourceFoundException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ErrorBody("Đường dẫn không tồn tại", Map.of()));
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    ResponseEntity<ErrorBody> methodNotAllowed(HttpRequestMethodNotSupportedException e) {
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
            .body(new ErrorBody("Phương thức " + e.getMethod() + " không được hỗ trợ cho đường dẫn này", Map.of()));
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    ResponseEntity<ErrorBody> unsupportedMediaType(HttpMediaTypeNotSupportedException e) {
        return ResponseEntity.status(HttpStatus.UNSUPPORTED_MEDIA_TYPE)
            .body(new ErrorBody("Định dạng dữ liệu gửi lên không được hỗ trợ (cần JSON)", Map.of()));
    }

    /** Lưới an toàn: ràng buộc của CSDL (UNIQUE, FK) bắt được những gì tầng ứng dụng sót. */
    @ExceptionHandler(DuplicateKeyException.class)
    ResponseEntity<ErrorBody> duplicate(DuplicateKeyException e) {
        log.warn("Trùng dữ liệu: {}", e.getMostSpecificCause().getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(new ErrorBody("Dữ liệu bị trùng lặp", Map.of()));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ErrorBody> integrity(DataIntegrityViolationException e) {
        log.warn("Vi phạm ràng buộc CSDL: {}", e.getMostSpecificCause().getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT)
            .body(new ErrorBody("Thao tác vi phạm ràng buộc dữ liệu (đang được sử dụng hoặc trùng lặp)", Map.of()));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ErrorBody> unexpected(Exception e) {
        // KT-13: trình duyệt đã đóng kết nối (thường là luồng SSE) — không phải lỗi hệ thống, không ghi được phản hồi nữa.
        if (clientGone(e)) {
            log.debug("Client đã ngắt kết nối: {}", e.toString());
            return null;
        }
        log.error("Lỗi không mong đợi", e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
            .body(new ErrorBody("Đã có lỗi xảy ra, vui lòng thử lại", Map.of()));
    }
}
