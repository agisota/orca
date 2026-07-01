import type { Locator } from '@stablyai/playwright-test'
import { test, expect } from './helpers/rox-app'
import { openChecks } from './helpers/source-control-ai-generation'
import { seedPRCommentsSidebarFixture } from './helpers/pr-comments-sidebar-fixture'
import { waitForActiveWorktree, waitForSessionReady } from './helpers/store'

async function visibleTextX(card: Locator, text: string): Promise<number> {
  const textBox = await card.evaluate((element, targetText) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode
      const value = node.textContent ?? ''
      const index = value.indexOf(targetText)
      if (index === -1) {
        continue
      }
      const range = document.createRange()
      range.setStart(node, index)
      range.setEnd(node, index + targetText.length)
      const rect = range.getBoundingClientRect()
      return { x: rect.x }
    }
    return null
  }, text)
  if (!textBox) {
    throw new Error(`visible text not found: ${text}`)
  }
  return textBox.x
}

async function expectOpenTextNotShiftedLeft(
  openCard: Locator,
  conversationCard: Locator,
  openText: string,
  conversationText: string
): Promise<void> {
  const delta =
    (await visibleTextX(openCard, openText)) -
    (await visibleTextX(conversationCard, conversationText))
  // Why: the open rail is a real border, but focused row actions must not scroll content left.
  expect(delta).toBeGreaterThanOrEqual(0)
  expect(delta).toBeLessThanOrEqual(3)
}

test.describe('PR comments sidebar cards view', () => {
  test.beforeEach(async ({ roxPage }) => {
    await waitForSessionReady(roxPage)
    await waitForActiveWorktree(roxPage)
  })

  test('groups open, conversation, and resolved comments in cards layout', async ({ roxPage }) => {
    const { worktreeId } = await seedPRCommentsSidebarFixture(roxPage)
    await openChecks(roxPage, worktreeId)

    const commentsSection = roxPage.getByText('Comments', { exact: true })
    await expect(commentsSection).toBeVisible({ timeout: 10_000 })

    await expect(roxPage.getByText('Needs review · 1')).toBeVisible()
    await expect(roxPage.getByText('Please update this handler before merge.')).toBeVisible()
    await expect(roxPage.getByText('alice')).toBeVisible()
    await expect(roxPage.getByText('Open', { exact: true })).toBeVisible()
    await expect(roxPage.getByText('LGTM on the overall approach.')).toBeVisible()

    const openThreadCard = roxPage.getByTestId('pr-comment-group').filter({
      hasText: 'Please update this handler before merge.'
    })
    const conversationCard = roxPage.getByTestId('pr-comment-group').filter({
      hasText: 'LGTM on the overall approach.'
    })
    await expect(openThreadCard).toBeVisible()
    await expect(conversationCard).toBeVisible()
    await expect(openThreadCard).toHaveClass(/shadow-xs/)
    await expectOpenTextNotShiftedLeft(
      openThreadCard,
      conversationCard,
      'Please update this handler before merge.',
      'LGTM on the overall approach.'
    )
    await expectOpenTextNotShiftedLeft(openThreadCard, conversationCard, 'alice', 'bob')

    const resolvedTrigger = roxPage.getByRole('button', { name: 'Resolved · 1' })
    await expect(resolvedTrigger).toBeVisible()
    await expect(roxPage.getByText('Already fixed upstream.')).toBeHidden()

    await resolvedTrigger.click()
    await expect(roxPage.getByText('Already fixed upstream.')).toBeVisible()
    await expect(roxPage.getByText('Resolved', { exact: true })).toBeVisible()
    await expect(
      roxPage
        .getByTestId('pr-comment-group')
        .filter({ hasText: 'Already fixed upstream.' })
        .getByRole('button', { name: 'Unresolve', exact: true })
    ).toBeVisible()

    await expect(roxPage.getByRole('button', { name: /^Add$/ })).toHaveCount(0)
  })

  test('can switch from grouped to chronological timeline order', async ({ roxPage }) => {
    const { worktreeId } = await seedPRCommentsSidebarFixture(roxPage)
    await openChecks(roxPage, worktreeId)

    await expect(roxPage.getByText('Needs review · 1')).toBeVisible({ timeout: 10_000 })
    await roxPage.getByRole('button', { name: 'Comment display options' }).click()
    await roxPage.getByRole('menuitemradio', { name: 'Timeline' }).click()

    await expect(roxPage.getByText('Needs review · 1')).toHaveCount(0)
    await expect(roxPage.getByText('Already fixed upstream.')).toBeVisible()

    const comments = [
      roxPage.getByText('Already fixed upstream.'),
      roxPage.getByText('Please update this handler before merge.'),
      roxPage.getByText('LGTM on the overall approach.')
    ]
    const positions = await Promise.all(
      comments.map(async (comment) => {
        const box = await comment.boundingBox()
        if (!box) {
          throw new Error(`Comment not visible: ${await comment.textContent()}`)
        }
        return box.y
      })
    )

    expect(positions[0]).toBeLessThan(positions[1])
    expect(positions[1]).toBeLessThan(positions[2])
  })

  test('queues an open thread for the agent from the visible row action and menu fallback', async ({
    roxPage
  }) => {
    const { worktreeId } = await seedPRCommentsSidebarFixture(roxPage)
    await openChecks(roxPage, worktreeId)

    await expect(roxPage.getByText('Needs review · 1')).toBeVisible({ timeout: 10_000 })

    const openThreadCard = roxPage.getByTestId('pr-comment-group').filter({
      hasText: 'Please update this handler before merge.'
    })
    await openThreadCard.hover()
    const visibleQueueButton = openThreadCard.getByRole('button', { name: 'Queue for agent' })
    await expect(visibleQueueButton).toBeVisible()
    await visibleQueueButton.click()
    await expect(visibleQueueButton).toBeHidden()
    await expect(
      roxPage.getByRole('button', { name: 'Send 1 queued comments to AI' })
    ).toBeVisible()
    await expect(roxPage.getByText('Queued', { exact: true })).toBeVisible()

    await roxPage.getByRole('button', { name: 'Clear queued comments' }).click()
    await expect(roxPage.getByRole('button', { name: 'Send 1 queued comments to AI' })).toBeHidden()
    await openThreadCard.hover()
    await expect(visibleQueueButton).toBeVisible()

    const actionsMenu = openThreadCard.getByRole('button', { name: 'More comment actions' })
    await actionsMenu.evaluate((element) => (element as HTMLElement).focus())
    await actionsMenu.press('Enter')
    const queueMenuItem = roxPage.getByRole('menuitem', { name: 'Queue for agent' })
    await queueMenuItem.click({ force: true })
    await expect(queueMenuItem).toBeHidden()

    await expect(
      roxPage.getByRole('button', { name: 'Send 1 queued comments to AI' })
    ).toBeVisible()
    await expect(roxPage.getByText('Queued', { exact: true })).toBeVisible()

    const queuedCard = roxPage.getByTestId('pr-comment-group').filter({
      hasText: 'Please update this handler before merge.'
    })
    const queuedCardBox = await queuedCard.boundingBox()
    const checkboxBox = await roxPage
      .getByRole('checkbox', { name: 'Select comment' })
      .first()
      .boundingBox()
    if (!queuedCardBox || !checkboxBox) {
      throw new Error('queued card and checkbox must be measurable')
    }
    expect(checkboxBox.x - queuedCardBox.x).toBeGreaterThanOrEqual(8)
  })

  test('keeps open card content aligned while the row menu is open', async ({ roxPage }) => {
    const { worktreeId } = await seedPRCommentsSidebarFixture(roxPage)
    await openChecks(roxPage, worktreeId)

    await expect(roxPage.getByText('Needs review · 1')).toBeVisible({ timeout: 10_000 })
    const openThreadCard = roxPage.getByTestId('pr-comment-group').filter({
      hasText: 'Please update this handler before merge.'
    })
    const conversationCard = roxPage.getByTestId('pr-comment-group').filter({
      hasText: 'LGTM on the overall approach.'
    })

    await openThreadCard.hover()
    const actionsMenu = openThreadCard.getByRole('button', { name: 'More comment actions' })
    await actionsMenu.evaluate((element) => (element as HTMLElement).focus())
    await actionsMenu.press('Enter')
    await expect(roxPage.getByRole('menuitem', { name: 'Queue for agent' })).toBeVisible()

    await expectOpenTextNotShiftedLeft(
      openThreadCard,
      conversationCard,
      'Please update this handler before merge.',
      'LGTM on the overall approach.'
    )
  })
})
