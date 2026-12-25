// The clipboard, read and written in main. Since Electron 44 it answers with
// promises and hands out typed pieces ("image/png") instead of ready pictures.
const { clipboard, ClipboardItem, nativeImage } = require('electron');

// The kinds nativeImage can open, the lossless one first.
const PICTURES = ['image/png', 'image/jpeg'];

// The copied picture, or an empty image when there is none.
async function readImage() {
  for (const item of await clipboard.read()) {
    const type = PICTURES.find((t) => item.types.includes(t));
    if (!type) continue;
    const img = nativeImage.createFromBuffer(Buffer.from(await (await item.getType(type)).arrayBuffer()));
    if (!img.isEmpty()) return img;
  }
  return nativeImage.createEmpty();
}

const readText = () => clipboard.readText();
const writeText = (text) => clipboard.writeText(text);
const writeImage = (img) => clipboard.write([new ClipboardItem({ 'image/png': new Blob([img.toPNG()], { type: 'image/png' }) })]);

module.exports = { readImage, readText, writeText, writeImage };
