'use strict'

/**
 * Asciidoctor extension: SPOTTER admonition.
 *
 * Adds a sixth admonition, alongside NOTE / TIP / IMPORTANT / WARNING / CAUTION, that the UI bundle styles with the
 * Spotter gradient border and icon (see .admonitionblock.spotter in the UI's admonitions.css).
 *
 * Supported syntax (the same shapes Asciidoctor accepts for the built-in admonitions):
 *
 *   SPOTTER: One or more lines of text,
 *   continuing until the next blank line.
 *
 *   [SPOTTER]
 *   Paragraph form.
 *
 *   [SPOTTER]
 *   ====
 *   Block form, which can hold lists, code, images, and so on.
 *   ====
 *
 * The output is Asciidoctor's normal admonition markup with name "spotter":
 *   <div class="admonitionblock spotter"><table><tr>
 *     <td class="icon"><i class="fa icon-spotter" title="Spotter"></i></td><td class="content">...</td>
 *   </tr></table></div>
 *
 * Register it in the Antora playbook:
 *   asciidoc:
 *     extensions:
 *       - ./extensions/spotter-admonition.js
 */

const SHORTHAND = /^SPOTTER:\s+(.*)$/
// delimiters whose contents must be left alone (listing, literal, passthrough, comment)
const VERBATIM_FENCE = /^(-{4,}|\.{4,}|\+{4,}|\/{4,})\s*$/

// How many lines to hand back to the reader per call. Asciidoctor.js spreads the array into a single function call,
// so one call with a very large page ("Maximum call stack size exceeded") overflows the stack; small chunks do not.
const RESTORE_CHUNK = 5000

// Puts lines back at the front of the reader. Chunks are restored last-to-first so the final order is unchanged.
// Newer Asciidoctor.js exposes unshiftLines; 2.x only exposes the underlying Opal method; pushInclude (which does
// not spread the array) is the last resort.
function restoreLines (reader, lines) {
  const unshift = typeof reader.unshiftLines === 'function'
    ? (chunk) => reader.unshiftLines(chunk)
    : typeof reader.$unshift_lines === 'function' ? (chunk) => reader.$unshift_lines(chunk) : null
  if (unshift === null) return reader.pushInclude(lines, '<stdin>', '<stdin>', 1, {})
  for (let end = lines.length; end > 0; end -= RESTORE_CHUNK) {
    unshift(lines.slice(Math.max(0, end - RESTORE_CHUNK), end))
  }
}

module.exports.register = function register (registry) {
  // Rewrites "SPOTTER: text" paragraphs to "[SPOTTER]" paragraphs before parsing.
  registry.preprocessor(function () {
    this.process((doc, reader) => {
      // Peek first (getLines does not consume): nearly every page has no SPOTTER shorthand, and those pages are
      // left completely untouched rather than being read out and put back.
      if (!reader.getLines().some((line) => SHORTHAND.test(line))) return reader
      const lines = reader.readLines()
      const out = []
      let fence = null
      let atParagraphStart = true
      for (const line of lines) {
        const fenceMatch = VERBATIM_FENCE.exec(line)
        if (fenceMatch) {
          if (fence === null) fence = fenceMatch[1]
          else if (fenceMatch[1] === fence) fence = null
          out.push(line)
          atParagraphStart = false
          continue
        }
        if (fence !== null) {
          out.push(line)
          continue
        }
        if (line.trim() === '') {
          out.push(line)
          atParagraphStart = true
          continue
        }
        const match = atParagraphStart ? SHORTHAND.exec(line) : null
        if (match) {
          out.push('[SPOTTER]', match[1])
        } else {
          out.push(line)
        }
        atParagraphStart = false
      }
      restoreLines(reader, out)
      return reader
    })
  })

  // Turns [SPOTTER] paragraphs and [SPOTTER] ==== example blocks into admonition blocks named "spotter".
  registry.block('SPOTTER', function () {
    this.onContext(['paragraph', 'example'])
    this.process((parent, reader, attrs) => {
      const lines = reader.getLines()
      const attributes = Object.assign({}, attrs, { name: 'spotter', textlabel: 'Spotter' })
      if (attrs['cloaked-context'] === 'example') {
        const block = this.createBlock(parent, 'admonition', [], attributes, { content_model: 'compound' })
        this.parseContent(block, lines)
        return block
      }
      return this.createBlock(parent, 'admonition', lines, attributes)
    })
  })
}
