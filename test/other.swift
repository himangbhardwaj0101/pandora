// The other app test/mac.js works beside: one window with words in it, where the test expects it. TextEdit doesn't
// always open a window on GitHub's Macs. Built by the test: swiftc test/other.swift -o OtherApp
import AppKit

let app = NSApplication.shared
app.setActivationPolicy(.regular)

let bar = NSMenu(), first = NSMenuItem(), edit = NSMenuItem(), items = NSMenu(title: "Edit")
bar.addItem(first); bar.addItem(edit); first.submenu = NSMenu(); edit.submenu = items
items.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
items.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
items.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
app.mainMenu = bar

let n = CommandLine.arguments.dropFirst().prefix(4).compactMap { Double($0) } // x, y from the top, width, height
let tall = NSScreen.screens[0].frame.height
let window = NSWindow(contentRect: .zero, styleMask: [.titled, .closable, .resizable], backing: .buffered, defer: false)
window.title = "Other app"
window.setFrame(NSRect(x: n[0], y: tall - n[1] - n[3], width: n[2], height: n[3]), display: true)
let words = NSTextView(frame: window.contentView!.bounds)
words.autoresizingMask = [.width, .height]
words.isRichText = false
words.font = .systemFont(ofSize: 18)
words.string = "Words from another app"
words.drawsBackground = true
window.contentView!.addSubview(words)

// The strip along the bottom is dragged out as words, the way a browser hands them over.
final class Strip: NSView, NSDraggingSource {
    override func draw(_ r: NSRect) { NSColor.systemOrange.setFill(); bounds.fill(); ("Drag these words" as NSString).draw(at: NSPoint(x: 12, y: 10)) }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func mouseDown(with event: NSEvent) {}
    override func mouseDragged(with event: NSEvent) {
        let item = NSDraggingItem(pasteboardWriter: "Dragged from another app" as NSString)
        item.setDraggingFrame(NSRect(x: 12, y: 0, width: 200, height: 36), contents: NSImage(size: NSSize(width: 200, height: 36), flipped: false) { r in NSColor.systemOrange.setFill(); r.fill(); return true })
        beginDraggingSession(with: [item], event: event, source: self)
    }
    func draggingSession(_ s: NSDraggingSession, sourceOperationMaskFor c: NSDraggingContext) -> NSDragOperation { .copy }
}
window.contentView!.addSubview(Strip(frame: NSRect(x: 0, y: 0, width: window.contentView!.bounds.width, height: 36)))
window.makeKeyAndOrderFront(nil)
window.makeFirstResponder(words)
app.activate(ignoringOtherApps: true)
app.run()
