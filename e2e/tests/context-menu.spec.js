import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'Needs a mouse')
  await page.goto('/e2e/fixtures/context-menu.html')
  await expect(page.getByTestId('row')).toBeVisible()
})

for (const target of ['row', 'card']) {
  test(`right-click on a ${target} opens the menu at the pointer`, async ({
    page,
  }) => {
    const box = await page.getByTestId(target).boundingBox()
    const point = { x: box.x + 120, y: box.y + 10 }
    await page.mouse.click(point.x, point.y, { button: 'right' })
    const menu = page.getByRole('menu')
    await expect(menu).toBeVisible()
    await expect
      .poll(async () => Math.abs((await menu.boundingBox()).x - point.x))
      .toBeLessThan(12)
    expect((await menu.boundingBox()).y).toBeGreaterThanOrEqual(point.y - 1)
    await expect(page.getByTestId('opened')).toHaveText('0')

    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
  })
}

test('right-click works on a button inside the row', async ({ page }) => {
  await page.getByText('Row button').click({ button: 'right' })
  await expect(page.getByRole('menu')).toBeVisible()
})

test('moving with the right button held does not swipe the row', async ({
  page,
}) => {
  const box = await page.getByTestId('row').boundingBox()
  await page.mouse.move(box.x + 20, box.y + 10)
  await page.mouse.down({ button: 'right' })
  await expect(page.getByRole('menu')).toBeVisible()
  await page.mouse.move(box.x + 300, box.y + 12, { steps: 10 })
  const moved = await page.getByTestId('row').boundingBox()
  await page.mouse.up({ button: 'right' })
  expect(moved.x).toBe(box.x)
})

test('a touch long press keeps its own meaning', async ({ page }) => {
  await page.getByTestId('row').evaluate(node =>
    node.dispatchEvent(
      new PointerEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        pointerType: 'touch',
      }),
    ),
  )
  await expect(page.getByRole('menu')).toBeHidden()
})

test('right-click while selecting opens the bulk menu', async ({ page }) => {
  const menu = page.getByRole('menu')
  const selected = page.getByTestId('selected')
  await page.getByText('Select tasks').click()
  await page.getByText('Bulk task 1').click()
  await page.getByText('Bulk task 2').click()
  await expect(selected).toHaveText('1,2')

  // Outside the selection: it joins.
  await page.getByText('Bulk task 3').click({ button: 'right' })
  await expect(selected).toHaveText('1,2,3')
  await expect(menu).toBeVisible()

  // Escape closes the menu and keeps the selection.
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(selected).toHaveText('1,2,3')

  await page.getByText('Bulk task 1').click({ button: 'right' })
  await expect(selected).toHaveText('1,2,3')
  await menu.getByRole('menuitem', { name: 'Complete' }).click()
  await expect(page.getByTestId('log')).toHaveText('complete')
  await expect(menu).toBeHidden()

  await page.getByText('Bulk task 1').click({ button: 'right' })
  await menu.getByRole('menuitem', { name: 'Due' }).click()
  await page.getByRole('menuitem', { name: 'Tomorrow' }).click()
  await expect(page.getByTestId('log')).toHaveText('complete,due')
  await expect(menu).toBeHidden()
})

test('the bar button menu leaves out what the bar already has', async ({
  page,
}) => {
  await page.getByText('Select tasks').click()
  await page.getByText('Bulk task 1').click()
  await page.getByRole('button', { name: 'More actions' }).click()
  const menu = page.getByRole('menu')
  await expect(menu).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: 'Complete' })).toHaveCount(0)
})
