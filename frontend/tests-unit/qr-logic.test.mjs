// Test đơn vị cho logic thuần của trang gọi món QR. Chạy (trong thư mục frontend):
//   node --experimental-strip-types --test tests-unit/qr-logic.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shortDishName, portionOf } from '../src/lib/dishName.ts';
import { ITEM_STATUS, firstStepLabel } from '../src/features/ordering/qrStatus.ts';

test('shortDishName', () => {
  assert.equal(shortDishName('Ribeye bò Úc 300g'), 'Ribeye bò Úc');
  assert.equal(shortDishName('Thăn ngoại bò Úc (Striploin) 250g'), 'Thăn ngoại bò Úc');
  assert.equal(shortDishName('Ribeye Wagyu Úc MB4+ 200g'), 'Ribeye Wagyu Úc MB4+');
  assert.equal(shortDishName('Tomahawk bò Úc 1,1kg (2–3 người)'), 'Tomahawk bò Úc');
  assert.equal(shortDishName('Nước suối (chai 500ml)'), 'Nước suối');
  assert.equal(shortDishName('Bún bò Huế'), 'Bún bò Huế');
});

test('portionOf', () => {
  assert.equal(portionOf('Ribeye bò Úc 300g'), '300g');
  assert.equal(portionOf('Tomahawk bò Úc 1,1kg (2–3 người)'), '1,1kg');
  assert.equal(portionOf('Bún bò Huế'), null);
});

test('ITEM_STATUS labels', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(ITEM_STATUS).map(([k, v]) => [k, v.label])), {
    unconfirmed: 'Chờ xác nhận', pending: 'Chờ bếp làm', cooking: 'Bếp đang làm',
    done: 'Đã xong', served: 'Đã mang ra', cancelled: 'Đã hủy',
  });
  assert.equal(ITEM_STATUS.cooking.tone, 'fire');
  assert.equal(ITEM_STATUS.done.tone, 'ok');
});

test('firstStepLabel', () => {
  assert.equal(firstStepLabel([{ status: 'unconfirmed' }, { status: 'cooking' }]), 'Chờ xác nhận');
  assert.equal(firstStepLabel([{ status: 'pending' }, { status: 'pending' }]), 'Đã xác nhận');
  assert.equal(firstStepLabel([{ status: 'cancelled' }, { status: 'pending' }]), 'Đã xác nhận');
});
