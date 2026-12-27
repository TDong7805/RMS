# -*- coding: utf-8 -*-
"""Dựng file Word kịch bản kiểm thử toàn hệ thống RMS.

Chạy:  python tools/kiem-thu/dung_file.py docs/kiem-thu/KichBan_KiemThu_RMS.docx
Không cần cài thêm gói: tự ghi các file XML của định dạng .docx bằng zipfile.
Sửa nội dung ở noi_dung_1..5.py, sửa cách trình bày ở file này.
"""
import os
import re
import sys
import zipfile
from xml.sax.saxutils import escape

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from noi_dung_1 import PHAN_1, PHAN_2  # noqa: E402
from noi_dung_2 import PHAN_3, PHAN_4, PHAN_5  # noqa: E402
from noi_dung_3 import PHAN_6, PHAN_7  # noqa: E402
from noi_dung_4 import PHAN_8, PHAN_9, PHAN_10, PHAN_11  # noqa: E402
from noi_dung_5 import PHAN_12  # noqa: E402

CAC_PHAN = [PHAN_1, PHAN_2, PHAN_3, PHAN_4, PHAN_5, PHAN_6, PHAN_7, PHAN_8, PHAN_9, PHAN_10, PHAN_11, PHAN_12]
NGAY = '21/12/2026'
PHIEN_BAN = '1.2'

FONT = 'Times New Roman'
# A4 ngang, lề 2 cm
PAGE_W, PAGE_H, MARGIN = 16838, 11906, 1134
CONTENT_W = PAGE_W - 2 * MARGIN  # 14570
# Cột bảng ca kiểm thử: Mã | Tên ca | Điều kiện trước | Các bước | Kết quả mong đợi | Kết quả | Ghi chú
COLS = [1050, 2150, 2100, 3350, 3820, 1000, 1100]
assert sum(COLS) == CONTENT_W
HEAD_FILL = 'D9E2F3'
GROUP_FILL = 'EEF3FA'


# ---------- phần tử XML ----------
def runs(text, size=24, bold=False, italic=False, color=None):
    """Chuỗi có **đậm** thành các w:r."""
    out = []
    for i, part in enumerate(re.split(r'\*\*', text)):
        if not part:
            continue
        b = bold or (i % 2 == 1)
        rpr = f'<w:rFonts w:ascii="{FONT}" w:hAnsi="{FONT}" w:cs="{FONT}" w:eastAsia="{FONT}"/>'
        if b:
            rpr += '<w:b/><w:bCs/>'
        if italic:
            rpr += '<w:i/><w:iCs/>'
        if color:
            rpr += f'<w:color w:val="{color}"/>'
        rpr += f'<w:sz w:val="{size}"/><w:szCs w:val="{size}"/>'
        out.append(f'<w:r><w:rPr>{rpr}</w:rPr><w:t xml:space="preserve">{escape(part)}</w:t></w:r>')
    return ''.join(out)


def para(text='', size=24, bold=False, italic=False, align=None, style=None, before=40, after=40,
         keep_next=False, color=None, page_break_before=False, indent_left=None):
    ppr = ''
    if style:
        ppr += f'<w:pStyle w:val="{style}"/>'
    if keep_next:
        ppr += '<w:keepNext/>'
    if page_break_before:
        ppr += '<w:pageBreakBefore/>'
    ppr += f'<w:spacing w:before="{before}" w:after="{after}" w:line="264" w:lineRule="auto"/>'
    if indent_left is not None:
        ppr += f'<w:ind w:left="{indent_left}"/>'
    if align:
        ppr += f'<w:jc w:val="{align}"/>'
    return f'<w:p><w:pPr>{ppr}</w:pPr>{runs(text, size, bold, italic, color)}</w:p>'


def heading(text, level):
    return f'<w:p><w:pPr><w:pStyle w:val="Heading{level}"/></w:pPr>{runs(text, 32 if level == 1 else 26, True)}</w:p>'


def page_break():
    return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'


def cell(content_xml, width, fill=None, span=None, vmerge=None):
    tcpr = f'<w:tcW w:w="{width}" w:type="dxa"/>'
    if span:
        tcpr += f'<w:gridSpan w:val="{span}"/>'
    if fill:
        tcpr += f'<w:shd w:val="clear" w:color="auto" w:fill="{fill}"/>'
    tcpr += '<w:tcMar><w:top w:w="40" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/>' \
            '<w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar>'
    if not content_xml:
        content_xml = '<w:p/>'
    return f'<w:tc><w:tcPr>{tcpr}</w:tcPr>{content_xml}</w:tc>'


def table(widths, rows_xml):
    borders = ''.join(f'<w:{s} w:val="single" w:sz="4" w:space="0" w:color="808080"/>'
                      for s in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'))
    grid = ''.join(f'<w:gridCol w:w="{w}"/>' for w in widths)
    return (f'<w:tbl><w:tblPr><w:tblW w:w="{sum(widths)}" w:type="dxa"/><w:tblLayout w:type="fixed"/>'
            f'<w:tblBorders>{borders}</w:tblBorders></w:tblPr><w:tblGrid>{grid}</w:tblGrid>{"".join(rows_xml)}</w:tbl>')


def row(cells_xml, header=False, cant_split=True):
    trpr = ''
    if cant_split:
        trpr += '<w:cantSplit/>'
    if header:
        trpr += '<w:tblHeader/>'
    return f'<w:tr><w:trPr>{trpr}</w:trPr>{"".join(cells_xml)}</w:tr>'


def cell_lines(text, size=21, numbered=False, bold=False, align=None):
    parts = [p.strip() for p in text.split('|') if p.strip()] if text else []
    if not parts:
        return para('', size, before=0, after=0)
    out = []
    for i, p in enumerate(parts):
        t = f'{i + 1}. {p}' if numbered and len(parts) > 1 else p
        out.append(para(t, size, bold=bold, before=0, after=20, align=align))
    return ''.join(out)


def simple_table(widths, header, rows, size=22):
    trs = [row([cell(para(h, size, bold=True, before=0, after=0, keep_next=True), w, HEAD_FILL) for h, w in zip(header, widths)], header=True)]
    for r in rows:
        trs.append(row([cell(cell_lines(str(v), size), w) for v, w in zip(r, widths)]))
    return table(widths, trs)


def bullet(text, size=24):
    return (f'<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>'
            f'<w:spacing w:before="20" w:after="20" w:line="264" w:lineRule="auto"/></w:pPr>{runs(text, size)}</w:p>')


# ---------- nội dung ----------
def dem_ca(phan):
    return sum(len(ca) for _, ca in phan['nhom'])


def bia():
    x = [para('', before=1800, after=0)]
    x.append(para('HỆ THỐNG QUẢN LÝ NHÀ HÀNG ROYAL BEEF (RMS)', 30, True, align='center', after=200))
    x.append(para('KỊCH BẢN KIỂM THỬ TOÀN HỆ THỐNG', 44, True, align='center', after=200, color='1F3864'))
    x.append(para('Kiểm thử chức năng theo từng khu: Quản lý, Kho, Bếp, Phục vụ, Thu ngân, Cổng nhân viên, '
                  'khách gọi món QR, website khách hàng', 24, italic=True, align='center', after=600))
    info = [('Phiên bản', PHIEN_BAN), ('Ngày lập', NGAY), ('Căn cứ', 'Mã nguồn nhánh main (migration tới V45)'),
            ('Tổng số ca kiểm thử', str(sum(dem_ca(p) for p in CAC_PHAN))), ('Người lập', ''), ('Người duyệt', '')]
    w = [3200, 6000]
    trs = [row([cell(para(k, 24, True, before=20, after=20), w[0], GROUP_FILL),
                cell(para(v, 24, before=20, after=20), w[1])]) for k, v in info]
    tbl = table(w, trs).replace('<w:tblPr>', '<w:tblPr><w:jc w:val="center"/>', 1)
    x.append(tbl)
    return ''.join(x)


def thong_tin_chung():
    x = [page_break(), heading('Thông tin chung', 1)]
    x.append(heading('1. Mục đích và phạm vi', 2))
    x.append(para('Tài liệu liệt kê các ca kiểm thử chức năng cho toàn bộ hệ thống RMS, viết dựa trên mã nguồn hiện tại. '
                  'Người kiểm thử làm theo các bước trên giao diện và so với kết quả mong đợi.'))
    for t in ['Trong phạm vi: mọi trang của 5 khu nhân viên, Cổng nhân viên, trang gọi món QR, website khách hàng, '
              'các luồng nhiều vai trò và một số kiểm tra phi chức năng (cỡ màn hình, phân quyền, cập nhật trực tiếp).',
              'Ngoài phạm vi: kiểm thử API tự động (đã có trong thư mục tests/, hơn 1.200 bước), kiểm thử đơn vị JUnit '
              '(mvn test), kiểm thử tải, chấm công bằng camera thật trên nhiều thiết bị.',
              'Chức năng chưa làm (không kiểm): chia hóa đơn, rút / nộp tiền giữa ca két, nhiều két cùng lúc.']:
        x.append(bullet(t))

    x.append(heading('2. Môi trường kiểm thử', 2))
    x.append(simple_table([3600, 10970], ['Thành phần', 'Yêu cầu'], [
        ('Cơ sở dữ liệu', 'MySQL 8, CSDL riêng cho kiểm thử (ví dụ rms_test hoặc rms_dev). Không dùng CSDL đang chạy thật.'),
        ('Backend', 'cd backend; $env:DB_NAME=\'rms_test\'; mvn spring-boot:run (cổng 8080). Nếu VS Code đang mở mã Java, '
                    'nên đóng gói rồi chạy java -jar để tránh backend lỗi giữa chừng.'),
        ('Frontend', 'cd frontend; npm run dev, mở http://localhost:3000'),
        ('Trình duyệt', 'Chrome hoặc Edge bản mới. Máy tính 1440 và 1024; điện thoại hoặc cửa sổ 390 cho khu Phục vụ, '
                        'Cổng nhân viên, trang QR, website.'),
        ('Camera', 'Chấm công khuôn mặt cần camera và trang mở bằng HTTPS hoặc localhost.'),
        ('Dữ liệu mẫu', 'Có sẵn khi tạo CSDL mới ở chế độ dev: 2 tháng bán hàng tới ngày tạo, đơn đang mở ở T03, VIP01, SV01; '
                        'T-bone bò Úc tạm hết; bàn trống để thử: T05.'),
    ]))

    x.append(heading('3. Tài khoản mẫu (mật khẩu chung Rms@2026)', 2))
    x.append(simple_table([2700, 3300, 2400, 6170], ['Tài khoản', 'Vai trò', 'Vào trang', 'Ghi chú'], [
        ('tuan.nguyen', 'Quản lý nhà hàng', '/quan-ly', 'Mã duyệt giảm giá 246810'),
        ('khu.thu.ngan', 'Thu ngân – máy quầy dùng chung', '/thu-ngan', 'Thu tiền, mở / kết ca phải chọn tên thu ngân'),
        ('linh.tran, khoa.le', 'Thu ngân – tài khoản riêng', '/nhan-vien', 'Mã PIN đứng quầy: linh.tran 1357, khoa.le 2468'),
        ('khu.bep', 'Bếp – màn hình chung', '/bep', 'Màn bếp, kiểm tra nguyên liệu, công thức'),
        ('hung.pham, mai.vo, son.dang', 'Bếp – tài khoản riêng', '/nhan-vien', 'Cổng nhân viên'),
        ('thao.bui', 'Quản lý kho', '/kho', 'Cũng vào được Cổng nhân viên'),
        ('nam.hoang, vy.ngo, phuc.do, quynh.ly, binh.vu', 'Phục vụ', '/phuc-vu', 'Phải chấm công vào ca mới thao tác'),
        ('duc.huynh, hoa.dinh', 'Chưa đổi mật khẩu', '/doi-mat-khau', 'Thử bắt đổi mật khẩu lần đầu'),
        ('trang.phan, an.truong', 'Đã khóa', '—', 'Thử đăng nhập tài khoản bị khóa'),
    ]))

    x.append(heading('4. Cấu hình cần bật / tắt khi thử', 2))
    x.append(simple_table([4300, 2400, 7870], ['Cài đặt (Quản lý → Cấu hình hệ thống)', 'Mặc định', 'Dùng cho ca'], [
        ('Gọi món tại bàn → Phục vụ xác nhận món', 'Bật', 'PV-06…PV-08, QR-18'),
        ('Gọi món tại bàn → Khách nhập mã bàn', 'Tắt', 'TN-08, PV-12, QR-05…QR-07, PCN-07'),
        ('Thanh toán → Giảm giá tại quầy → Thu ngân tự giảm tối đa', '10%', 'QL-60, TN-30…TN-33'),
        ('Thanh toán → Mã PIN thu ngân', 'Tắt', 'QL-63, QL-64, TN-34…TN-36, NV-10…NV-14'),
        ('Giờ hoạt động', 'Theo dữ liệu mẫu', 'QR-04, PV-22, WEB-08. Thử ngoài giờ thì sửa giờ hoạt động.'),
    ]))
    x.append(para('Thử xong nhớ đưa các cài đặt về như cũ.', italic=True))

    x.append(heading('5. Cách ghi kết quả', 2))
    for t in ['Làm xong hẳn một nhóm rồi mới sang nhóm khác. Mỗi ca ghi Đạt / Lỗi ở cột Kết quả.',
              'Ca Lỗi: ghi ở cột Ghi chú thiết bị, cỡ màn hình, ảnh chụp, các bước dẫn tới lỗi.',
              'Ca chưa làm được vì thiếu điều kiện (ví dụ không có camera) ghi "Chưa thử" và lý do.',
              'Với mọi trang có bảng, kiểm thêm phân trang, trạng thái trống khi lọc không ra, thu nhỏ cửa sổ không vỡ bố cục.',
              'Mã ca (ví dụ TN-31) dùng khi báo lỗi để mọi người cùng tìm đúng ca.']:
        x.append(bullet(t))
    x.append(simple_table([2200, 12370], ['Mức lỗi', 'Ý nghĩa'], [
        ('Nghiêm trọng', 'Sai tiền, mất dữ liệu, lộ dữ liệu, vào được khu không có quyền, hệ thống không dùng được.'),
        ('Cao', 'Một chức năng chính không làm được, không có cách khác.'),
        ('Trung bình', 'Chức năng chạy nhưng sai một phần, hoặc phải làm vòng.'),
        ('Thấp', 'Lỗi giao diện, chữ, căn lề; không ảnh hưởng nghiệp vụ.'),
    ]))

    x.append(heading('6. Danh sách các phần', 2))
    rows = [(p['ten'], str(len(p['nhom'])), str(dem_ca(p))) for p in CAC_PHAN]
    rows.append(('Tổng cộng', str(sum(len(p['nhom']) for p in CAC_PHAN)), str(sum(dem_ca(p) for p in CAC_PHAN))))
    x.append(simple_table([10570, 2000, 2000], ['Phần', 'Số nhóm', 'Số ca'], rows))
    return ''.join(x)


def phan_xml(phan):
    x = [page_break(), heading(phan['ten'], 1), para(phan['gioi_thieu'], italic=True, after=120)]
    for ten_nhom, cac_ca in phan['nhom']:
        x.append(heading(ten_nhom, 2))
        header = ['Mã', 'Tên ca kiểm thử', 'Điều kiện trước', 'Các bước thực hiện', 'Kết quả mong đợi', 'Kết quả', 'Ghi chú']
        trs = [row([cell(para(h, 21, True, before=0, after=0, align='center', keep_next=True), w, HEAD_FILL)
                    for h, w in zip(header, COLS)], header=True)]
        for ma, ten, dk, buoc, kq in cac_ca:
            trs.append(row([
                cell(para(ma, 21, True, before=0, after=0), COLS[0]),
                cell(para(ten, 21, before=0, after=0), COLS[1]),
                cell(cell_lines(dk), COLS[2]),
                cell(cell_lines(buoc, numbered=True), COLS[3]),
                cell(cell_lines(kq), COLS[4]),
                cell(para('☐ Đạt', 21, before=0, after=20) + para('☐ Lỗi', 21, before=0, after=0), COLS[5]),
                cell('', COLS[6]),
            ]))
        x.append(table(COLS, trs))
        x.append(para('', before=0, after=60))
    return ''.join(x)


def tong_hop():
    x = [page_break(), heading('Tổng hợp kết quả', 1)]
    w = [6170, 1400, 1400, 1400, 1400, 2800]
    rows = [(p['ten'], str(dem_ca(p)), '', '', '', '') for p in CAC_PHAN]
    rows.append(('Tổng cộng', str(sum(dem_ca(p) for p in CAC_PHAN)), '', '', '', ''))
    x.append(simple_table(w, ['Phần', 'Số ca', 'Đạt', 'Lỗi', 'Chưa thử', 'Ghi chú'], rows))
    x.append(heading('Danh sách lỗi phát hiện', 2))
    w2 = [700, 1300, 5000, 1700, 1600, 1600, 2670]
    x.append(simple_table(w2, ['STT', 'Mã ca', 'Mô tả lỗi', 'Mức lỗi', 'Người phát hiện', 'Ngày', 'Trạng thái xử lý'],
                          [('', '', '', '', '', '', '') for _ in range(8)]))
    x.append(heading('Xác nhận', 2))
    w3 = [4856, 4857, 4857]
    trs = [row([cell(para(h, 24, True, align='center'), ww, HEAD_FILL) for h, ww in zip(
        ['Người kiểm thử', 'Người phụ trách phát triển', 'Người duyệt'], w3)])]
    trs.append(row([cell(para('(Ký, ghi rõ họ tên, ngày)', 21, italic=True, align='center', before=0, after=900), ww) for ww in w3]))
    x.append(table(w3, trs))
    return ''.join(x)


# ---------- các file của gói docx ----------
def document_xml():
    body = bia() + thong_tin_chung() + ''.join(phan_xml(p) for p in CAC_PHAN) + tong_hop()
    sect = (f'<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/>'
            f'<w:pgSz w:w="{PAGE_W}" w:h="{PAGE_H}" w:orient="landscape"/>'
            f'<w:pgMar w:top="{MARGIN}" w:right="{MARGIN}" w:bottom="{MARGIN}" w:left="{MARGIN}" '
            f'w:header="567" w:footer="567" w:gutter="0"/><w:titlePg/></w:sectPr>')
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            f'<w:body>{body}{sect}</w:body></w:document>')


STYLES = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="{FONT}" w:hAnsi="{FONT}" w:cs="{FONT}" w:eastAsia="{FONT}"/>
<w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="40"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>
<w:pPr><w:keepNext/><w:spacing w:before="120" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr>
<w:rPr><w:rFonts w:ascii="{FONT}" w:hAnsi="{FONT}" w:cs="{FONT}"/><w:b/><w:bCs/><w:color w:val="1F3864"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>
<w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr>
<w:rPr><w:rFonts w:ascii="{FONT}" w:hAnsi="{FONT}" w:cs="{FONT}"/><w:b/><w:bCs/><w:color w:val="2F5496"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/>
<w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/>
<w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>'''

NUMBERING = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/>
<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="&#8226;"/><w:lvlJc w:val="left"/>
<w:pPr><w:ind w:left="567" w:hanging="283"/></w:pPr></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
</w:numbering>'''

FOOTER = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:p><w:pPr><w:pStyle w:val="Footer"/><w:jc w:val="center"/></w:pPr>
<w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">Kịch bản kiểm thử RMS – Royal Beef · Trang </w:t></w:r>
<w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>
<w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>
<w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>
<w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>1</w:t></w:r>
<w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p>
</w:ftr>'''

CONTENT_TYPES = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>'''

RELS = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>'''

DOC_RELS = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
<Relationship Id="rIdNumbering" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
</Relationships>'''

CORE = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
 xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/"
 xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>Kịch bản kiểm thử toàn hệ thống RMS</dc:title><dc:language>vi-VN</dc:language>
</cp:coreProperties>'''


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'KichBan_KiemThu_RMS.docx'
    ma = [c[0] for p in CAC_PHAN for _, ca in p['nhom'] for c in ca]
    trung = {m for m in ma if ma.count(m) > 1}
    if trung:
        sys.exit(f'Trùng mã ca: {sorted(trung)}')
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', CONTENT_TYPES)
        z.writestr('_rels/.rels', RELS)
        z.writestr('docProps/core.xml', CORE)
        z.writestr('word/_rels/document.xml.rels', DOC_RELS)
        z.writestr('word/document.xml', document_xml())
        z.writestr('word/styles.xml', STYLES)
        z.writestr('word/numbering.xml', NUMBERING)
        z.writestr('word/footer1.xml', FOOTER)
    print(f'Đã ghi {out}: {len(CAC_PHAN)} phần, {len(ma)} ca kiểm thử')


if __name__ == '__main__':
    main()
