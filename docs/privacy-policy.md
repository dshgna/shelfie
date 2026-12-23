# Privacy notice (draft)

A plain-language draft for Shelfie's privacy notice, to match the store privacy labels (roadmap
step 9). Only the sections written so far are here; the rest of the notice is still to come.

## Reading screenshots of your orders

If you use Upload screenshots in Fill my shelves, Shelfie reads the screenshots you choose to find
what you bought. Nothing is sent until you press Read, and only the screenshots you chose are sent.

Before anything leaves your device, the app checks that each file is a picture, makes it smaller
and saves a new copy of it. The new copy holds only the picture itself: location, camera and other
details stored inside the original file are not included. The original file stays where it was.

Each screenshot is sent, one at a time, to Shelfie's reading service, which passes the picture to
an AI service provider to find the products in it: the name, brand, size and how many. Shelfie's
reading service does not send the provider your account, your email address, your device or the
file's name, and it keeps no copy or record of your screenshots or of what was read from them.
Shelfie keeps only the products you choose to add to your shelves, and the app decides which shelf
each one goes on, on your device.

Anything visible in a screenshot is part of the picture that is sent, so crop out addresses, card
numbers and anything else you would rather not share before you choose it.

## Scanning barcodes

The phone app uses your camera only to read barcodes, on your phone. Camera images are never
saved and never sent anywhere.

If, and only if, you turn on online lookup ("Look up barcodes online"), the barcode number is sent
to Shelfie's lookup service, which asks Open Food Facts and its sister databases for beauty, pet
food and household products (Open Beauty Facts, Open Pet Food Facts and Open Products Facts) for
the product's name on your behalf. Open Food Facts does not receive your account, your phone or
your address, and Shelfie's lookup keeps no record of the barcode. See Open Food Facts' own privacy
policy: https://world.openfoodfacts.org/privacy

Product data from Open Food Facts, Open Beauty Facts, Open Pet Food Facts and Open Products Facts
is available under the Open Database License (ODbL).

## Reading a product link

Shelfie first reads a product name, brand and size from the link itself on your device. It does not
open or fetch the product page during this step. Tracking parameters are removed, and the cleaned
shop link is kept on the item so Shop now can open it.

Online link reading is off by default. If you turn on "Look up links online" and press Read link,
Shelfie's signed-in service receives only that cleaned URL and fetches its public HTTPS page
without cookies. It checks redirects and refuses private or internal addresses. The service reads
the page's built-in product details and, if needed, its barcode; it keeps no page, barcode or item
record. A shop receives a request from Shelfie's service, not your device or account.

If that still does not find a name, Shelfie shows a separate "Ask Shelfie to read this page"
button. Only after you press it does Shelfie send the page's visible text (not the page or URL) to
its AI service to identify one product. It does not send other items or your account details, and
keeps no copy of that text or the AI reply. You can instead type the details yourself.
