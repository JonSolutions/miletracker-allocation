const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:3000';
const BACKEND = process.env.BACKEND_URL || 'http://localhost:5000';

const ARTIFACTS = process.env.ARTIFACTS_DIR || '/logs/artifacts';
try {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
} catch (e) {
  void e;
}

function writeJson(name, data) {
  try {
    fs.writeFileSync(path.join(ARTIFACTS, name), JSON.stringify(data, null, 2));
  } catch (e) {
    void e;
  }
}

function uniqueId(tag) {
  return `qa.${tag}.${Date.now()}.${Math.floor(Math.random() * 1e6)}`;
}

async function createProject(request, name, budget) {
  const resp = await request.post(`${BACKEND}/api/projects`, { data: { name, budget } });
  expect(resp.ok(), `creating project "${name}" should succeed`).toBeTruthy();
  return resp.json();
}

test('[P2P] can create a new project', async ({ page }) => {
  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  const uId = uniqueId('project');
  await page.fill('input[placeholder="Project Name"]', uId);
  await page.fill('input[placeholder="Total Budget ($)"]', '500');
  await page.click('[data-testid="create-proj-btn"]');
  await expect(page.locator('.container')).toContainText(uId);
});

test('[F2P][D1] a 19.99% milestone on a $100 budget pays out exactly $19.99', async ({ request, page }) => {
  const proj = await createProject(request, uniqueId('d1-float'), 100);
  await request.post(`${BACKEND}/api/projects/${proj.id}/milestones`, {
    data: { title: 'Design', percent: 19.99 }
  });

  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  const payoutLocator = page.locator(`[data-testid^="payout-"]`).first();

  await expect(payoutLocator, 'a 19.99% milestone on a $100 budget must pay out exactly $19.99').toHaveText(
    /\$19\.99(?!\d)/,
    { timeout: 8000 }
  );
});

test('[F2P][D2] deleted milestones do not count toward the project total allocated percentage', async ({
  request,
  page
}) => {
  const proj = await createProject(request, uniqueId('d2-integrity'), 1000);
  const mResp = await request.post(`${BACKEND}/api/projects/${proj.id}/milestones`, {
    data: { title: 'Old Milestone', percent: 50 }
  });
  const updated = await mResp.json();
  const milestoneId = updated.milestones[0].id;

  await request.delete(`${BACKEND}/api/projects/${proj.id}/milestones/${milestoneId}`);

  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  const allocLocator = page.getByTestId(`alloc-${proj.id}`);

  await expect(
    allocLocator,
    'a removed milestone must be completely excluded from the total allocated percentage'
  ).toHaveText('Allocated: 0.00%', { timeout: 8000 });
});

test('[F2P][D3] marking a milestone as paid instantly updates its status badge on screen', async ({
  request,
  page
}) => {
  const proj = await createProject(request, uniqueId('d3-stale'), 500);
  const mResp = await request.post(`${BACKEND}/api/projects/${proj.id}/milestones`, {
    data: { title: 'Kickoff', percent: 10 }
  });
  const updated = await mResp.json();
  const milestoneId = updated.milestones[0].id;

  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const badge = page.getByTestId(`status-${milestoneId}`);
  await expect(badge).toHaveText('Pending');

  await page.getByTestId(`pay-${milestoneId}`).click();

  await expect(
    badge,
    'the status badge must update immediately after marking a milestone paid, without a page reload'
  ).toHaveText('Paid', { timeout: 8000 });
});

test('[F2P][D4] deleting a project successfully removes it', async ({ request, page }) => {
  const proj = await createProject(request, uniqueId('d4-delete'), 1000);

  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const deleteButton = page.getByTestId(`del-proj-${proj.id}`);
  await deleteButton.waitFor({ state: 'attached', timeout: 10000 });
  await deleteButton.click();

  await expect(page.getByTestId(`proj-${proj.id}`)).toHaveCount(0, { timeout: 8000 });

  const listRes = await request.get(`${BACKEND}/api/projects`);
  const list = await listRes.json();
  const found = list.find((p) => p.id === proj.id);
  writeJson('d4_project_after.json', found);

  expect(found, 'the delete route must correctly coerce the ID and actually remove the project').toBeUndefined();
});

test('[F2P][D5] rapid double-clicking Add Milestone only creates one milestone', async ({ page, request }) => {
  const uId = uniqueId('d5-race');
  await createProject(request, uId, 500);

  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  await page.reload({ waitUntil: 'domcontentloaded' });

  const card = page.locator('.card', { hasText: uId });
  await card.locator('input[placeholder="Milestone Name"]').fill('Race Condition Test');
  await card.locator('input[placeholder="Percentage (%)"]').fill('10');

  const addButton = card.locator('button:has-text("Add Milestone")');
  await addButton.waitFor({ state: 'attached', timeout: 10000 });

  // Dispatch two clicks back-to-back inside the page's own JS turn, before
  // either handler has had a chance to await anything -- two separate
  // locator.click() calls can get serialized by Playwright's own
  // actionability waiting and land after the first submission already
  // completed, which would pass vacuously either way.
  await addButton.evaluate((el) => {
    el.click();
    el.click();
  });

  await page.waitForTimeout(1000);
  const res = await request.get(`${BACKEND}/api/projects`);
  const projects = await res.json();
  const targetProj = projects.find((p) => p.name === uId);
  writeJson('d5_milestones.json', targetProj.milestones);

  expect(
    targetProj.milestones.length,
    'a rapid double-click on Add Milestone must not create the same milestone twice'
  ).toBe(1);
});

test('[F2P][D6] the allocation progress bar is actually visible on screen', async ({ request, page }) => {
  const proj = await createProject(request, uniqueId('d6-layout'), 1000);

  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  const barEl = page.getByTestId(`prog-bar-${proj.id}`);
  await barEl.waitFor({ state: 'attached' });

  const box = await barEl.boundingBox();
  writeJson('d6_box.json', box);

  expect(box.height, 'the progress bar must actually be visible on screen').toBeGreaterThan(0);
});

test('[F2P][D7] a milestone that brings the allocation exactly to 100% is accepted', async ({ request }) => {
  const proj = await createProject(request, uniqueId('d7-boundary'), 100);

  await request.post(`${BACKEND}/api/projects/${proj.id}/milestones`, {
    data: { title: 'First Half', percent: 60 }
  });
  const secondResp = await request.post(`${BACKEND}/api/projects/${proj.id}/milestones`, {
    data: { title: 'Second Half', percent: 40 }
  });
  writeJson('d7_status.json', { status: secondResp.status() });

  expect(
    secondResp.ok(),
    'a milestone that brings total allocation exactly to 100% must be permitted'
  ).toBeTruthy();
});

test('[P2P] a new project with no milestones shows zero allocation and an empty milestone list', async ({
  request
}) => {
  const proj = await createProject(request, uniqueId('p2p-empty'), 200);

  const listRes = await request.get(`${BACKEND}/api/projects`);
  const list = await listRes.json();
  const found = list.find((p) => p.id === proj.id);

  expect(found.totalAllocated, 'a freshly created project with no milestones should show zero allocation').toBe(0);
  expect(found.milestones.length, 'a freshly created project should have no milestones').toBe(0);
});
