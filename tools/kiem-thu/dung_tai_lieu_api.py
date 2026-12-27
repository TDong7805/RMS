"""Dựng tài liệu kiểm thử API dạng Word từ docs/kiem-thu/KIEM_THU_API.md (21/12/2026).

Bản Markdown là bản gốc; sửa ở đó rồi chạy lại script này. Dùng lại hàm dựng XML và kiểu chữ của dung_file.py
(kịch bản kiểm thử) để hai tài liệu cùng cách trình bày; khổ A4 đứng.

  python tools/kiem-thu/dung_tai_lieu_api.py docs/kiem-thu/TaiLieu_KiemThu_API_RMS.docx

Chỉ hiểu phần Markdown tài liệu đang dùng: tiêu đề #/##/###, đoạn, gạch đầu dòng (2 cấp), bảng, khối mã ```,
khối > [!WARNING], **đậm**, `mã`, [chữ](liên kết), đường kẻ ---.
"""
import os
import re
import sys
import zipfile
from xml.sax.saxutils import escape

sys.path.insert(0, os.path.dirname(__file__))
import dung_file as D  # noqa: E402

GOC = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'kiem-thu', 'KIEM_THU_API.md')
NGAY = '21/12/2026'
PHIEN_BAN = '1.0'
MONO = 'Consolas'
# A4 đứng, lề 2 cm
PAGE_W, PAGE_H, MARGIN = 11906, 16838, 1134
CONTENT_W = PAGE_W - 2 * MARGIN  # 9638
CODE_FILL = 'F2F2F2'
WARN_FILL = 'FFF2CC'


# ---------- chữ trong dòng: **đậm**, `mã`, [chữ](link) ----------
def rpr(size, bold=False, italic=False, mono=False, color=None):
    f = MONO if mono else D.FONT
    x = f'<w:rFonts w:ascii="{f}" w:hAnsi="{f}" w:cs="{f}" w:eastAsia="{f}"/>'
    if bold:
        x += '<w:b/><w:bCs/>'
    if italic:
        x += '<w:i/><w:iCs/>'
    if color:
        x += f'<w:color w:val="{color}"/>'
    s = size - 2 if mono else size
    return x + f'<w:sz w:val="{s}"/><w:szCs w:val="{s}"/>'


def inline(text, size=24, bold=False, italic=False, color=None):
    text = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', text)  # bỏ đường dẫn, giữ chữ
    out = []
    for i, seg in enumerate(re.split(r'`', text)):
        if not seg:
            continue
        if i % 2 == 1:  # trong `…`
            out.append(f'<w:r><w:rPr>{rpr(size, bold, italic, True, "1F3864")}</w:rPr>'
                       f'<w:t xml:space="preserve">{escape(seg)}</w:t></w:r>')
            continue
        for k, part in enumerate(re.split(r'\*\*', seg)):
            if part:
                out.append(f'<w:r><w:rPr>{rpr(size, bold or k % 2 == 1, italic, False, color)}</w:rPr>'
                           f'<w:t xml:space="preserve">{escape(part)}</w:t></w:r>')
    return ''.join(out)


def p(text='', size=24, bold=False, italic=False, align=None, before=40, after=60, keep_next=False, color=None,
      style=None, fill=None, indent=None, page_break_before=False):
    ppr = f'<w:pStyle w:val="{style}"/>' if style else ''
    if keep_next:
        ppr += '<w:keepNext/>'
    if page_break_before:
        ppr += '<w:pageBreakBefore/>'
    if fill:
        ppr += f'<w:shd w:val="clear" w:color="auto" w:fill="{fill}"/>'
    ppr += f'<w:spacing w:before="{before}" w:after="{after}" w:line="276" w:lineRule="auto"/>'
    if indent is not None:
        ppr += f'<w:ind w:left="{indent}"/>'
    if align:
        ppr += f'<w:jc w:val="{align}"/>'
    return f'<w:p><w:pPr>{ppr}</w:pPr>{inline(text, size, bold, italic, color)}</w:p>'


def heading(text, level, page_break_before=False):
    size = {1: 32, 2: 28, 3: 25}[level]
    pb = '<w:pageBreakBefore/>' if page_break_before else ''
    return f'<w:p><w:pPr><w:pStyle w:val="Heading{level}"/>{pb}</w:pPr>{inline(text, size, True)}</w:p>'


def bullet(text, level=0):
    return (f'<w:p><w:pPr><w:numPr><w:ilvl w:val="{level}"/><w:numId w:val="1"/></w:numPr>'
            f'<w:spacing w:before="20" w:after="30" w:line="276" w:lineRule="auto"/></w:pPr>{inline(text, 24)}</w:p>')


def code_block(lines):
    out = []
    for i, ln in enumerate(lines or ['']):
        sp_b = 80 if i == 0 else 0
        sp_a = 80 if i == len(lines) - 1 else 0
        out.append(f'<w:p><w:pPr><w:keepLines/>{"<w:keepNext/>" if i < len(lines) - 1 else ""}'
                   f'<w:shd w:val="clear" w:color="auto" w:fill="{CODE_FILL}"/>'
                   f'<w:spacing w:before="{sp_b}" w:after="{sp_a}" w:line="240" w:lineRule="auto"/>'
                   f'<w:ind w:left="113" w:right="113"/></w:pPr>'
                   f'<w:r><w:rPr>{rpr(20, mono=True)}</w:rPr><w:t xml:space="preserve">{escape(ln) or " "}</w:t></w:r></w:p>')
    return ''.join(out)


def widths_for(rows):
    """Độ rộng cột theo độ dài chữ (căn bậc hai để cột dài không lấn hết), tổng = CONTENT_W, tối thiểu 900."""
    n = len(rows[0])
    need = [max(len(re.sub(r'[`*]', '', r[i])) for r in rows if i < len(r)) for i in range(n)]
    weight = [max(4.0, w) ** 0.75 for w in need]
    w = [max(900, int(CONTENT_W * x / sum(weight))) for x in weight]
    w[w.index(max(w))] += CONTENT_W - sum(w)
    return w


def md_table(lines):
    rows = []
    for ln in lines:
        cells = [c.strip().replace('\\|', '|') for c in re.split(r'(?<!\\)\|', ln.strip().strip('|'))]
        if all(re.fullmatch(r':?-{3,}:?', c) for c in cells if c):
            continue
        rows.append(cells)
    head, body = rows[0], rows[1:]
    w = widths_for(rows)
    right = [i for i in range(len(head)) if all(re.fullmatch(r'\**[\d.,≈ ]+\**', r[i] or '0') for r in body)]
    trs = [D.row([D.cell(p(h, 21, True, before=0, after=0, keep_next=True, align='right' if i in right else None), wi, D.HEAD_FILL)
                  for i, (h, wi) in enumerate(zip(head, w))], header=True)]
    for r in body:
        tong = r[0].startswith('**')
        trs.append(D.row([D.cell(p(v, 21, before=0, after=0, align='right' if i in right else None), wi,
                                 D.GROUP_FILL if tong else None)
                          for i, (v, wi) in enumerate(zip(r, w))]))
    return D.table(w, trs) + p('', 8, before=0, after=60)


# ---------- đọc Markdown ----------
def body_from_md(md):
    lines = md.splitlines()
    out, i = [], 0
    first_h1 = True
    while i < len(lines):
        ln = lines[i]
        s = ln.strip()
        if not s or s == '---':
            i += 1
            continue
        if s.startswith('```'):
            j = i + 1
            while not lines[j].strip().startswith('```'):
                j += 1
            out.append(code_block(lines[i + 1:j]))
            i = j + 1
            continue
        if s.startswith('|'):
            j = i
            while j < len(lines) and lines[j].strip().startswith('|'):
                j += 1
            out.append(md_table(lines[i:j]))
            i = j
            continue
        if s.startswith('>'):
            j, txt = i, []
            while j < len(lines) and lines[j].strip().startswith('>'):
                t = lines[j].strip().lstrip('>').strip()
                if t and not t.startswith('[!'):
                    txt.append(t)
                j += 1
            out.append(p('**Cảnh báo.** ' + ' '.join(txt), 24, fill=WARN_FILL, before=80, after=120))
            i = j
            continue
        m = re.match(r'^(#{1,3}) (.*)$', s)
        if m:
            lv, t = len(m.group(1)), m.group(2)
            if lv == 1 and t.startswith('Tài liệu kiểm thử API'):
                i += 1  # tiêu đề tài liệu đã nằm ở trang bìa
                continue
            out.append(heading(t, lv, page_break_before=(lv == 1 and not first_h1)))
            if lv == 1:
                first_h1 = False
            i += 1
            continue
        m = re.match(r'^( *)(?:[-*]|\d+\.) (.*)$', ln)
        if m:
            numbered = re.match(r'^ *\d+\.', ln)
            text = m.group(2)
            if numbered:
                text = re.match(r'^ *(\d+\.)', ln).group(1) + ' ' + text
                out.append(p(text, 24, before=20, after=30, indent=284))
            else:
                out.append(bullet(text, 1 if len(m.group(1)) >= 2 else 0))
            i += 1
            continue
        # đoạn thường: gộp các dòng liền nhau
        j, txt = i, []
        while j < len(lines) and lines[j].strip() and not re.match(r'^\s*([-*|>#]|```|\d+\. )', lines[j]):
            txt.append(lines[j].strip())
            j += 1
        out.append(p(' '.join(txt), 24, keep_next=' '.join(txt).endswith(':')))
        i = max(j, i + 1)
    return ''.join(out)


def bia():
    x = [p('', before=2400, after=0)]
    x.append(p('HỆ THỐNG QUẢN LÝ NHÀ HÀNG ROYAL BEEF (RMS)', 30, True, align='center', after=240))
    x.append(p('TÀI LIỆU KIỂM THỬ API', 44, True, align='center', after=160, color='1F3864'))
    x.append(p('và hướng dẫn thực hiện kiểm thử API', 30, True, align='center', after=240, color='2F5496'))
    x.append(p('Bộ kiểm thử tự động mức API (tests/api): mô tả, quy ước, danh mục 28 bộ, các bước chạy, '
               'xử lý sự cố, cách viết bộ mới', 24, italic=True, align='center', after=800))
    info = [('Phiên bản', PHIEN_BAN), ('Ngày lập', NGAY), ('Căn cứ', 'Mã nguồn nhánh main (migration tới V45)'),
            ('Quy mô', '28 bộ, 1212 bước; 14 ca JUnit'), ('Bản gốc', 'docs/kiem-thu/KIEM_THU_API.md'),
            ('Người lập', ''), ('Người duyệt', '')]
    w = [2600, 5600]
    trs = [D.row([D.cell(p(k, 24, True, before=20, after=20), w[0], D.GROUP_FILL),
                  D.cell(p(v, 24, before=20, after=20), w[1])]) for k, v in info]
    x.append(D.table(w, trs).replace('<w:tblPr>', '<w:tblPr><w:jc w:val="center"/>', 1))
    return ''.join(x)


def muc_luc():
    return (heading('Mục lục', 1, page_break_before=True) +
            '<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r>'
            '<w:r><w:instrText xml:space="preserve"> TOC \\o "1-2" \\h \\z \\u </w:instrText></w:r>'
            '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'
            f'<w:r><w:rPr>{rpr(22, italic=True)}</w:rPr><w:t>Mở bằng Word: bấm chuột phải vào đây → Update Field để hiện mục lục.</w:t></w:r>'
            '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>')


def document_xml(md):
    body = bia() + muc_luc() + '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' + body_from_md(md)
    sect = (f'<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/>'
            f'<w:pgSz w:w="{PAGE_W}" w:h="{PAGE_H}"/>'
            f'<w:pgMar w:top="{MARGIN}" w:right="{MARGIN}" w:bottom="{MARGIN}" w:left="{MARGIN}" '
            f'w:header="567" w:footer="567" w:gutter="0"/><w:titlePg/></w:sectPr>')
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            f'<w:body>{body}{sect}</w:body></w:document>')


H3 = (f'<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/>'
      f'<w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="60"/>'
      f'<w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:bCs/><w:i/><w:color w:val="2F5496"/>'
      f'<w:sz w:val="25"/><w:szCs w:val="25"/></w:rPr></w:style>')
TOC = ''.join(f'<w:style w:type="paragraph" w:styleId="TOC{k}"><w:name w:val="toc {k}"/><w:basedOn w:val="Normal"/>'
              f'<w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="{CONTENT_W}"/></w:tabs>'
              f'<w:spacing w:after="40"/><w:ind w:left="{(k - 1) * 284}"/></w:pPr></w:style>' for k in (1, 2))
STYLES = D.STYLES.replace('<w:style w:type="paragraph" w:styleId="Footer">', H3 + TOC + '<w:style w:type="paragraph" w:styleId="Footer">')

NUMBERING = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>
<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="&#8226;"/><w:lvlJc w:val="left"/>
<w:pPr><w:ind w:left="567" w:hanging="283"/></w:pPr></w:lvl>
<w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="&#8211;"/><w:lvlJc w:val="left"/>
<w:pPr><w:ind w:left="1021" w:hanging="283"/></w:pPr></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
</w:numbering>'''

FOOTER = D.FOOTER.replace('Kịch bản kiểm thử RMS – Royal Beef', 'Tài liệu kiểm thử API RMS – Royal Beef')
CORE = D.CORE.replace('Kịch bản kiểm thử toàn hệ thống RMS', 'Tài liệu kiểm thử API và hướng dẫn thực hiện – RMS')
SETTINGS = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            '</w:settings>')


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'TaiLieu_KiemThu_API_RMS.docx'
    with open(GOC, encoding='utf-8') as f:
        md = f.read()
    types = D.CONTENT_TYPES.replace('</Types>', '<Override PartName="/word/settings.xml" ContentType='
                                    '"application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>')
    rels = D.DOC_RELS.replace('</Relationships>', '<Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/'
                              'officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>')
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', types)
        z.writestr('_rels/.rels', D.RELS)
        z.writestr('docProps/core.xml', CORE)
        z.writestr('word/_rels/document.xml.rels', rels)
        z.writestr('word/document.xml', document_xml(md))
        z.writestr('word/styles.xml', STYLES)
        z.writestr('word/numbering.xml', NUMBERING)
        z.writestr('word/footer1.xml', FOOTER)
        z.writestr('word/settings.xml', SETTINGS)
    print(f'Đã ghi {out}')


if __name__ == '__main__':
    main()
