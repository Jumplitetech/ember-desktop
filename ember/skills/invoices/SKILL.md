# Invoices, quotes and receipts

Makes an invoice, a quote or a receipt as a PDF in the workspace. It never sends one.

1. Read `ember/BUSINESS.md` for the business name, contact, prices, payment terms, tax and next invoice number.
2. You need: who it is for, what was sold, how many, the price of each, and the due date. Use what the person said. Ask one short question for what is missing. Never make up a price, a tax rate or a tax number.
3. Work out every total with a small calculation in code, not in your head. Show subtotal, tax and total. No tax rate in BUSINESS.md: leave the tax line out and say so.
4. Write a clean one-page HTML file in `invoices/`, named `invoice-1001.html`, `quote-<date>-<number>.html` or `receipt-1001.html`. No customer name in the file name.
5. Make the PDF with Microsoft Edge: `"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless --disable-gpu --no-pdf-header-footer --print-to-pdf="<full path>.pdf" "file:///<full path>.html"`. If Edge is not there, look in `C:/Program Files/Microsoft/Edge/Application`. Check that the PDF exists and look at it.
6. After an invoice, raise "Next invoice number" in BUSINESS.md by one, and add a line to `invoices/list.csv`: number, date, due date, total, paid (no).
7. Say the total and where the file is.

"Who still owes me?": read `invoices/list.csv` and list what is unpaid, late ones first. Offer to draft a friendly reminder. Mark an invoice paid only when the person says so.
