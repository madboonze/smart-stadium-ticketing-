package com.smartstadium.ticketing;

import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.Image;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.List;
import java.util.Locale;

/**
 * Turns a confirmed booking into a printable PDF, one page per seat.
 *
 * <p>The QR code is drawn from the project's own {@link QrCode}, the same generator the
 * web page and the gate scanner use, so a printed ticket and a screen ticket carry
 * identical codes. OpenPDF only lays the page out.</p>
 */
@Service
public class TicketPdfService {

    private static final Color INK = new Color(0x24, 0x12, 0x17);
    private static final Color SOFT = new Color(0x7a, 0x62, 0x6a);
    private static final Color BRAND = new Color(0xa8, 0x0f, 0x25);
    private static final Color HOT = new Color(0xe0, 0x43, 0x1a);
    private static final Color LINE = new Color(0xea, 0xda, 0xdd);

    /** One ticket per page. */
    public record TicketPage(
            String matchName,
            String stadiumName,
            String city,
            String kickoff,
            String customerName,
            String bookingReference,
            String ticketId,
            String seatLabel,
            BigDecimal price,
            String qrPayload) {
    }

    /**
     * Builds the PDF.
     *
     * @throws IllegalArgumentException if there is nothing to print
     * @throws IllegalStateException    if the document could not be written
     */
    public byte[] build(List<TicketPage> pages) {
        if (pages == null || pages.isEmpty()) {
            throw new IllegalArgumentException("There are no tickets to print.");
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document document = new Document(PageSize.A4, 42, 42, 46, 46);
        try {
            PdfWriter.getInstance(document, out);
            document.addTitle("Smart Stadium ticket " + pages.get(0).bookingReference());
            document.addCreator("Smart Stadium");
            document.open();

            for (int i = 0; i < pages.size(); i++) {
                if (i > 0) {
                    document.newPage();
                }
                writePage(document, pages.get(i), i + 1, pages.size());
            }
            document.close();
        } catch (RuntimeException ex) {
            throw new IllegalStateException("Could not build the ticket PDF.", ex);
        } catch (Exception ex) {
            // OpenPDF throws a checked DocumentException; IO problems land here too.
            throw new IllegalStateException("Could not build the ticket PDF.", ex);
        }
        return out.toByteArray();
    }

    private void writePage(Document document, TicketPage page, int number, int total)
            throws Exception {

        // ---- masthead
        PdfPTable head = new PdfPTable(2);
        head.setWidthPercentage(100);
        head.setWidths(new float[]{2.4f, 1f});
        head.addCell(cell(new Phrase("SMART STADIUM", font(20, Font.BOLD, Color.WHITE)),
                BRAND, Element.ALIGN_LEFT));
        head.addCell(cell(new Phrase("MATCH TICKET", font(11, Font.BOLD, Color.WHITE)),
                BRAND, Element.ALIGN_RIGHT));
        document.add(head);
        document.add(gap(16));

        // ---- the match
        document.add(paragraph(page.matchName(), font(26, Font.BOLD, INK)));
        String where = page.city() == null || page.city().isBlank()
                ? page.stadiumName()
                : page.stadiumName() + ", " + page.city();
        document.add(paragraph(where, font(12, Font.NORMAL, SOFT)));
        if (page.kickoff() != null && !page.kickoff().isBlank()) {
            document.add(paragraph("Kick-off: " + page.kickoff(), font(12, Font.NORMAL, SOFT)));
        }
        document.add(gap(18));

        // ---- the details
        PdfPTable facts = new PdfPTable(2);
        facts.setWidthPercentage(100);
        facts.setWidths(new float[]{1f, 1f});
        fact(facts, "Seat", page.seatLabel());
        fact(facts, "Price", money(page.price()));
        fact(facts, "Ticket holder", page.customerName());
        fact(facts, "Booking reference", page.bookingReference());
        fact(facts, "Ticket number", page.ticketId());
        fact(facts, "Ticket", number + " of " + total);
        document.add(facts);
        document.add(gap(22));

        // ---- the QR code
        Image qr = Image.getInstance(qrPng(page.qrPayload()));
        qr.scaleToFit(190, 190);
        qr.setAlignment(Element.ALIGN_CENTER);
        document.add(qr);
        document.add(gap(8));
        document.add(paragraph("Show this code at the gate. It admits one person once.",
                font(10.5f, Font.NORMAL, SOFT), Element.ALIGN_CENTER));
        document.add(gap(26));

        // ---- footer
        PdfPTable rule = new PdfPTable(1);
        rule.setWidthPercentage(100);
        PdfPCell bar = new PdfPCell(new Phrase(" "));
        bar.setFixedHeight(3f);
        bar.setBackgroundColor(LINE);
        bar.setBorder(Rectangle.NO_BORDER);
        rule.addCell(bar);
        document.add(rule);
        document.add(gap(8));
        document.add(paragraph(
                "This is a demonstration ticket issued by a college project. "
                        + "No payment was processed by a real provider.",
                font(9, Font.NORMAL, SOFT), Element.ALIGN_CENTER));
    }

    // ---------------------------------------------------------------- pieces

    private static Font font(float size, int style, Color colour) {
        return FontFactory.getFont(FontFactory.HELVETICA, size, style, colour);
    }

    private static Paragraph paragraph(String text, Font font) {
        return paragraph(text, font, Element.ALIGN_LEFT);
    }

    private static Paragraph paragraph(String text, Font font, int alignment) {
        Paragraph paragraph = new Paragraph(text == null ? "" : text, font);
        paragraph.setAlignment(alignment);
        return paragraph;
    }

    private static Paragraph gap(float height) {
        Paragraph spacer = new Paragraph(" ");
        spacer.setLeading(height);
        return spacer;
    }

    private static PdfPCell cell(Phrase phrase, Color background, int alignment) {
        PdfPCell cell = new PdfPCell(phrase);
        cell.setBackgroundColor(background);
        cell.setBorder(Rectangle.NO_BORDER);
        cell.setPadding(12f);
        cell.setHorizontalAlignment(alignment);
        cell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        return cell;
    }

    /** A label above its value, as one cell of the details grid. */
    private static void fact(PdfPTable table, String label, String value) {
        Paragraph block = new Paragraph();
        block.add(new Phrase(label.toUpperCase(Locale.ROOT) + "\n", font(8.5f, Font.BOLD, SOFT)));
        block.add(new Phrase(value == null || value.isBlank() ? "-" : value,
                font(14, Font.BOLD, "PRICE".equals(label.toUpperCase(Locale.ROOT)) ? HOT : INK)));
        PdfPCell cell = new PdfPCell(block);
        cell.setBorder(Rectangle.BOX);
        cell.setBorderColor(LINE);
        cell.setPadding(10f);
        table.addCell(cell);
    }

    private static String money(BigDecimal amount) {
        if (amount == null) {
            return "-";
        }
        NumberFormat format = NumberFormat.getNumberInstance(Locale.ENGLISH);
        format.setMaximumFractionDigits(2);
        return "AED " + format.format(amount);
    }

    /**
     * Renders the QR code to a PNG.
     *
     * <p>It is drawn module by module from {@link QrCode}, so the project keeps a single
     * QR implementation rather than adding a barcode library next to the one it has.</p>
     */
    private static byte[] qrPng(String payload) throws IOException {
        QrCode code = QrCode.encode(payload);
        int modules = code.getSize();
        int scale = 8;
        int border = 4;
        int pixels = (modules + border * 2) * scale;

        BufferedImage image = new BufferedImage(pixels, pixels, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = image.createGraphics();
        try {
            graphics.setColor(Color.WHITE);
            graphics.fillRect(0, 0, pixels, pixels);
            graphics.setColor(Color.BLACK);
            for (int y = 0; y < modules; y++) {
                for (int x = 0; x < modules; x++) {
                    if (code.isDark(x, y)) {
                        graphics.fillRect((x + border) * scale, (y + border) * scale, scale, scale);
                    }
                }
            }
        } finally {
            graphics.dispose();
        }

        ByteArrayOutputStream png = new ByteArrayOutputStream();
        ImageIO.write(image, "png", png);
        return png.toByteArray();
    }
}
