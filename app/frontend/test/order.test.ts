import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPlaces, withDeleted } from '../src/lib/order'

test('quem saiu volta para depois do vizinho de cima', () => {
  assert.deepEqual(withDeleted([1, 4], [1, 2, 3, 4]), [1, 2, 3, 4])
  assert.deepEqual(withDeleted([2, 3], [1, 2, 3]), [1, 2, 3])
  assert.deepEqual(withDeleted([3, 1, 5], [1, 2, 3]), [3, 1, 2, 5])
})

for (const [deleted, undone] of [[[2, 3], [3, 2]], [[2, 3], [2, 3]], [[3, 2], [2, 3]], [[3, 2], [3, 2]], [[1, 2, 4], [2, 4, 1]]] as const) {
  test(`apagar ${deleted} e desfazer ${undone} devolve a ordem`, () => {
    const places = createPlaces()
    let ids = [1, 2, 3, 4]
    for (const id of deleted) {
      places.remember(9, ids)
      ids = ids.filter(other => other !== id)
    }
    for (const id of undone) {
      const at = places.placeOf(9, id, ids)
      ids.splice(at, 0, id + 100)
      places.replace(id, id + 100)
    }
    assert.deepEqual(ids, [1, 2, 3, 4].map(id => ((deleted as readonly number[]).includes(id) ? id + 100 : id)))
  })
}

test('apagado de novo depois de renascer, ainda é achado pelo id antigo', () => {
  const places = createPlaces()
  places.remember(9, [1, 2])
  places.replace(1, 11)
  places.replace(1, 21)
  assert.equal(places.latest(1), 21)
  assert.equal(places.latest(11), 21)
})
