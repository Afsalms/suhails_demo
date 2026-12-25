# PhoneDesk demo

Mobile shop software, clickable demo. Unzip and open `index.html` in Chrome. Nothing to install.
Logins: owner / owner123, staff / staff123. Data stays in this browser only (Shop details > Reset demo data).

**TVS scanner:** plug into USB, open Scanner check, scan. It must be a 2D model to read QR, and must send Enter after each scan.

- `js/data.js`: data, GST, stock, accounts and repair rules, sample data
- `js/ui.js`: scanner capture, routing, forms, login
- `js/pages-*.js`: screens

**Daily flow:** Add stock: scan, check, save, sticker prints. New bill: scan the sticker, check, save.

**GST and accounts (owner login):** GST has GST out, GST in, HSN summary and the amount to pay. Accounts has the cash book, bank book, day book, expenses, and profit and loss. Open a customer, dealer or supplier for the statement.

**Returns:** scan the item on the Returns page. A sold item makes a credit note for the customer; an item in stock makes a debit note for the supplier. Faulty items are kept aside.

**Sticker printer:** set its size under Shop and printer, and make it the default printer. For printing without the print window, add `--kiosk-printing` to the Chrome shortcut. Every print then goes to the default printer.

**Installing as an app (PWA):** put this folder on any https address, open it in Chrome and choose Install app. It does not install when opened as a file. The demo still keeps data only in that browser.
