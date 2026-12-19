import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SYSTEM_PROMPT, TOOLS, calculateTotal, parseCalcArgs } from '../shared/assistant.ts'
import { PRODUCTS } from '../shared/products.ts'

const calc = (items: unknown) => parseCalcArgs({ items })

test('known ids pass', () => {
  const result = calc([{ id: 'ball-ruby', qty: 1 }, { id: 'candy', qty: 2 }])
  assert.deepEqual(result, { ok: true, args: { items: [{ id: 'ball-ruby', qty: 1 }, { id: 'candy', qty: 2 }] } })
})

test('a product name instead of an id is resolved to the id', () => {
  const result = calc([{ id: 'Шар «Рубиновый»', qty: 1 }, { id: 'пряничный домик', qty: 1 }])
  assert.deepEqual(result, { ok: true, args: { items: [{ id: 'ball-ruby', qty: 1 }, { id: 'house', qty: 1 }] } })
})

test('invented slugs from the screenshot are rejected, all of them at once', () => {
  const result = calc([
    { id: 'star-bethlehem', qty: 1 },
    { id: 'garland-color', qty: 2 },
    { id: 'gingerbread-house', qty: 1 },
    { id: 'straw-angels', qty: 1 },
    { id: 'frosty-morning-ball', qty: 4 },
    { id: 'forest-ball', qty: 4 },
  ])
  assert.equal(result.ok, false)
  if (result.ok) return
  for (const bad of ['star-bethlehem', 'gingerbread-house', 'straw-angels', 'frosty-morning-ball', 'forest-ball']) {
    assert.match(result.error, new RegExp(bad))
  }
  assert.doesNotMatch(result.error, /Позиция 2:/)
  assert.match(result.error, /spire-top/)
})

test('bad quantity names the product', () => {
  const result = calc([{ id: 'tree', qty: 0 }])
  assert.equal(result.ok, false)
  if (!result.ok) assert.match(result.error, /Ёлочка нарядная/)
})

test('quantity errors never carry the id advice, id errors do', () => {
  for (const qty of [0, -5, 2.5, 100, '3', null]) {
    const result = calc([{ id: 'ball-ruby', qty }])
    assert.equal(result.ok, false, `qty ${String(qty)}`)
    if (!result.ok) {
      assert.match(result.error, /qty должно быть целым числом от 1 до 99/)
      assert.doesNotMatch(result.error, /id/)
    }
  }
  const bad = calc([{ id: 'nope', qty: 1 }])
  assert.equal(bad.ok, false)
  if (!bad.ok) assert.match(bad.error, /Не придумывай id/)
})

test('the system prompt tells the model not to repair a bad quantity', () => {
  assert.match(SYSTEM_PROMPT, /никогда не исправляй его сам/)
  assert.match(SYSTEM_PROMPT, /минус/)
})

test('the system prompt forbids saying a product is missing before searching', () => {
  assert.match(SYSTEM_PROMPT, /Нельзя говорить, что товара или категории нет в каталоге, пока ты не вызвал find_products/)
  assert.match(SYSTEM_PROMPT, /предложи посчитать остальные/)
})

test('non-array and unreadable arguments are rejected', () => {
  assert.equal(calc('x').ok, false)
  assert.equal(parseCalcArgs('{not json').ok, false)
  assert.equal(calc([]).ok, false)
})

test('the tool schema lists every id with its name', () => {
  const calcTool = TOOLS.find((tool) => tool.function.name === 'calculate_total')!
  const id = (calcTool.function.parameters as any).properties.items.items.properties.id
  assert.deepEqual(id.enum, PRODUCTS.map((product) => product.id))
  for (const product of PRODUCTS) assert.ok(id.description.includes(`${product.id} = ${product.name}`))
})

test('totals come from catalog prices', () => {
  const total = calculateTotal([{ id: 'ball-ruby', qty: 1 }, { id: 'candy', qty: 2 }])
  assert.equal(total.total, 2300 + 2 * 1100 + 3000)
})
