import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

export async function reportPdf({ society, title, headers, rows, filters }) {
  const pdf = await PDFDocument.create()
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  pdf.setTitle(title + ' · ' + society)
  const ink = rgb(0.11, 0.13, 0.13)
  const muted = rgb(0.35, 0.35, 0.35)
  let page = pdf.addPage([842, 595])
  let y = 560
  const draw = (text, x, size, font = regular, color = ink) => {
    page.drawText(String(text ?? '').slice(0, 90), { x, y, size, font, color })
  }
  draw(society, 40, 10, regular, muted)
  y -= 16
  draw(title, 40, 16, bold)
  y -= 14
  const note = [filters.q, filters.from, filters.to, filters.status].filter(Boolean).join(' · ')
  if (note) {
    draw(note, 40, 9, regular, muted)
    y -= 14
  }
  const cols = Math.min(headers.length, 8)
  const width = (762) / cols
  const line = () => {
    if (y < 40) {
      page = pdf.addPage([842, 595])
      y = 560
    }
  }
  line()
  for (let i = 0; i < cols; i++) draw(headers[i], 40 + i * width, 9, bold, muted)
  y -= 12
  for (const row of rows.slice(0, 200)) {
    line()
    for (let i = 0; i < cols; i++) draw(row[i], 40 + i * width, 8)
    y -= 11
  }
  return Buffer.from(await pdf.save())
}
