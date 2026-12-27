"""Dựng lại nội dung docs/kiem-thu/phieu-test.html từ kịch bản kiểm thử (noi_dung_1..5.py).

Chạy: python tools/kiem-thu/dung_phieu_test.py
Chỉ thay dòng `const DEFAULT_SECTIONS = [...]` và dòng ngày cập nhật trong trang, phần HTML / JS khác giữ nguyên.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from dung_file import CAC_PHAN, NGAY  # noqa: E402

HTML = os.path.join(HERE, '..', '..', 'docs', 'kiem-thu', 'phieu-test.html')

# Vai trò hiện ở cột "Vai trò", theo tiền tố mã ca
VAI_TRO = {
    'CH': 'Chung', 'QL': 'Quản lý', 'KHO': 'Kho', 'BEP': 'Bếp', 'PV': 'Phục vụ', 'TN': 'Thu ngân',
    'NV': 'Nhân viên', 'QR': 'Khách', 'WEB': 'Khách (website)', 'E2E': 'Nhiều vai trò', 'PCN': 'Chung',
}
# Phần 12 gồm nhiều khu: lấy theo nhóm
VAI_TRO_BS = ['Chung', 'Thu ngân', 'Thu ngân', 'Quản lý', 'Chung', 'Chung', 'Nhiều vai trò']


def note(i, text):
    return {'kind': 'note', 'id': f'N{i}', 'role': '', 'action': text, 'expect': ''}


def chuan_bi():
    tk = [
        ('`tuan.nguyen`', 'Quản lý nhà hàng, vào `/quan-ly`. Mã duyệt giảm giá `246810`.'),
        ('`khu.thu.ngan`', 'Thu ngân, máy quầy dùng chung, vào `/thu-ngan`. Thu tiền, mở / kết ca phải chọn tên thu ngân.'),
        ('`linh.tran`, `khoa.le`', 'Thu ngân, tài khoản riêng, vào `/nhan-vien`. Mã PIN đứng quầy: linh.tran `1357`, khoa.le `2468`.'),
        ('`khu.bep`', 'Bếp, màn hình chung, vào `/bep`.'),
        ('`hung.pham`, `mai.vo`, `son.dang`', 'Bếp, tài khoản riêng, vào `/nhan-vien`.'),
        ('`thao.bui`', 'Quản lý kho, vào `/kho`.'),
        ('`nam.hoang`, `vy.ngo`, `phuc.do`, `quynh.ly`, `binh.vu`', 'Phục vụ, vào `/phuc-vu`. Phải chấm công vào ca mới thao tác.'),
        ('`duc.huynh`, `hoa.dinh`', 'Chưa đổi mật khẩu: thử bắt đổi mật khẩu lần đầu.'),
        ('`trang.phan`, `an.truong`', 'Đã khóa: thử đăng nhập tài khoản bị khóa.'),
    ]
    cau_hinh = [
        ('Gọi món tại bàn → Phục vụ xác nhận món', 'Bật', 'PV-06…PV-08, QR-18'),
        ('Gọi món tại bàn → Khách nhập mã bàn', 'Tắt', 'TN-08, PV-12, QR-05…QR-07, PCN-07'),
        ('Thanh toán → Giảm giá tại quầy → Thu ngân tự giảm tối đa', '10%', 'QL-60, TN-30…TN-33'),
        ('Thanh toán → Mã PIN thu ngân', 'Tắt', 'QL-63, QL-64, TN-34…TN-36, NV-10…NV-14'),
        ('Giờ hoạt động', 'theo dữ liệu mẫu (10:00–22:00, T7/CN 09:00–23:00)', 'QR-04, PV-22, WEB-08'),
    ]
    n = 0

    def nx(text):
        nonlocal n
        n += 1
        return note(n, text)

    return {'id': '0', 'title': 'Chuẩn bị', 'note': '', 'groups': [
        {'title': 'Chạy hệ thống trên CSDL test', 'rows': [
            nx('**CSDL riêng để test**, ví dụ `rms_test`. Không dùng `rms_db` đang chạy thật. CSDL mới tạo ở chế độ dev có sẵn '
               'dữ liệu mẫu: 2 tháng bán hàng, đơn đang mở ở T03, VIP01, SV01; T-bone bò Úc tạm hết; bàn trống để thử: T05.'),
            nx('**Backend:** `cd backend; $env:DB_NAME=\'rms_test\'; $env:RMS_UPLOAD_DIR=\'uploads-test\'; mvn spring-boot:run` (cổng 8080).'),
            nx('**Frontend:** `cd frontend; npm run dev`, mở `http://localhost:3000`.'),
            nx('**Làm lại từ đầu:** tắt backend, `DROP DATABASE rms_test`, xóa `backend\\uploads-test`, chạy lại backend để nạp lại dữ liệu mẫu.'),
            nx('**Trình duyệt:** Chrome / Edge bản mới, máy tính 1440 và 1024; cửa sổ 390 cho Phục vụ, Cổng nhân viên, trang QR, website. '
               'Chấm công khuôn mặt cần camera và trang mở bằng HTTPS hoặc localhost.'),
            nx('Mã QR của bàn: Quản lý → Sơ đồ bàn → bấm bàn → **Mã QR**.'),
        ]},
        {'title': 'Tài khoản mẫu (mật khẩu chung Rms@2026)', 'rows': [nx(f'**{a}:** {b}') for a, b in tk]},
        {'title': 'Cấu hình cần bật / tắt khi thử (Quản lý → Cấu hình hệ thống)', 'rows':
            [nx(f'**{a}:** mặc định {b}. Dùng cho {c}.') for a, b, c in cau_hinh]
            + [nx('Thử xong nhớ đưa các cài đặt về như cũ.')]},
        {'title': 'Cách ghi kết quả', 'rows': [
            nx('Làm xong hẳn một nhóm rồi mới sang nhóm khác. Ca lỗi ghi rõ thiết bị, cỡ màn hình, ảnh chụp, các bước dẫn tới lỗi.'),
            nx('Ca chưa làm được vì thiếu điều kiện (ví dụ không có camera) thì để trống kết quả, ghi "Chưa thử" và lý do ở ô ghi chú.'),
            nx('Mức lỗi: **Nghiêm trọng** (sai tiền, mất / lộ dữ liệu, vào được khu không có quyền), **Cao** (chức năng chính không làm được), '
               '**Trung bình** (sai một phần, phải làm vòng), **Thấp** (giao diện, chữ, căn lề).'),
            nx('Báo lỗi kèm mã ca (ví dụ `TN-31`) để mọi người cùng tìm đúng ca.'),
        ]},
    ]}


def tach(s):
    return [x.strip() for x in s.split(' | ') if x.strip()]


def dong(ma, ten, dk, buoc, kq, vai_tro):
    b = tach(buoc)
    act = f'**{ten}**'
    if dk and dk.strip() not in ('', '—', '-'):
        act += f'\nĐiều kiện: {dk.strip()}'
    act += '\n' + ('\n'.join(f'{i}. {x}' for i, x in enumerate(b, 1)) if len(b) > 1 else (b[0] if b else ''))
    k = tach(kq)
    exp = '\n'.join(f'• {x}' for x in k) if len(k) > 1 else (k[0] if k else '')
    return {'kind': 'test', 'id': ma, 'role': vai_tro, 'action': act, 'expect': exp}


def phan(i, p):
    ten = re.sub(r'^Phần \d+\.\s*', '', p['ten'])
    groups = []
    for gi, (tieu_de, cas) in enumerate(p['nhom']):
        rows = []
        for ma, t, dk, buoc, kq in cas:
            tien_to = ma.rsplit('-', 1)[0]
            vt = VAI_TRO_BS[gi] if tien_to == 'BS' else VAI_TRO[tien_to]
            rows.append(dong(ma, t, dk, buoc, kq, vt))
        groups.append({'title': tieu_de, 'rows': rows})
    return {'id': str(i), 'title': ten, 'note': p.get('gioi_thieu', ''), 'groups': groups}


def main():
    sections = [chuan_bi()] + [phan(i, p) for i, p in enumerate(CAC_PHAN, 1)]
    js = 'const DEFAULT_SECTIONS = ' + json.dumps(sections, ensure_ascii=False, separators=(',', ':')) + ';'
    with open(HTML, encoding='utf-8', newline='') as f:
        html = f.read()
    html, n = re.subn(r'^const DEFAULT_SECTIONS = .*;\r?$', lambda m: js, html, count=1, flags=re.M)
    if n != 1:
        sys.exit('Không tìm thấy dòng DEFAULT_SECTIONS')
    so_ca = sum(1 for s in sections for g in s['groups'] for r in g['rows'] if r['kind'] == 'test')
    html, n = re.subn(r'(<span id="ngayCapNhat">)[^<]*(</span>)',
                      lambda m: f'{m.group(1)}{so_ca} ca, cập nhật {NGAY}{m.group(2)}', html)
    if n != 1:
        sys.exit('Không tìm thấy chỗ ghi ngày cập nhật (span#ngayCapNhat)')
    with open(HTML, 'w', encoding='utf-8', newline='') as f:
        f.write(html)
    print(f'Đã ghi {len(sections)} mục, {so_ca} ca vào phieu-test.html')


if __name__ == '__main__':
    main()
