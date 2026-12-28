const fs = require('fs');

const TOKEN = process.env.GITHUB_TOKEN;
const REPO = 'eddyflores100-lang/marketnow';
// F-08 fix: 0 (cron sin inputs) ya no significa "todos" (16h de dispatches):
// rueda un lote rotativo de 100 por semana.
const RAW_MAX = parseInt(process.env.MAX_SKILLS || '0', 10);
const MAX = RAW_MAX > 0 ? RAW_MAX : 100;

if (!TOKEN) {
  console.error('✗ GITHUB_TOKEN not set');
  process.exit(1);
}

// F-08 fix: skills_index.json fue eliminado (split 2026-09-26);
// skills-lite.json es la fuente viva del catálogo.
const skillsPath = 'aep-marketplace/public/api/skills-lite.json';
let skills;
try {
  skills = JSON.parse(fs.readFileSync(skillsPath, 'utf8'));
} catch (e) {
  console.error('✗ No pude leer ' + skillsPath + ': ' + e.message);
  process.exit(1);
}
const eligible = skills.filter(s =>
  s.source?.url && s.source.url.includes('github.com')
);

console.log(`Catálogo: ${skills.length} skills; ${eligible.length} L2-eligible (source.url → github.com).`);
console.log(`Lote de esta corrida: ${Math.min(MAX, eligible.length)} (tope por defecto 100 — rotativo semanal).`);

// Rotación: empieza donde terminó la semana anterior (determinístico por fecha)
const weekIndex = Math.floor(Date.now() / (7 * 24 * 3600 * 1000));
const start = (weekIndex * MAX) % Math.max(eligible.length, 1);
const batch = [];
for (let i = 0; i < Math.min(MAX, eligible.length); i++) {
  batch.push(eligible[(start + i) % eligible.length]);
}
console.log(`Offset rotativo: ${start} → skills ${batch[0]?.id}..${batch[batch.length - 1]?.id}`);

let triggered = 0, failed = 0, skipped = 0, pinned = 0;

async function triggerOne(skill) {
  const payload = {
    event_type: 'sentinel-l2-audit',
    client_payload: {
      skill_id: skill.id,
      repo_url: skill.source.url,
      triggered_at: new Date().toISOString(),
      triggered_by: 'sentinel-l2-reaudit.yml (weekly cron)',
    },
  };
  // F-03: si la entrada del catálogo está pineada, audita ESE árbol
  if (skill.source?.pinned_commit_sha && /^[0-9a-f]{40}$/.test(skill.source.pinned_commit_sha)) {
    payload.client_payload.commit_sha = skill.source.pinned_commit_sha;
    pinned++;
  }
  const res = await fetch(
    `https://api.github.com/repos/${REPO}/dispatches`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'marketnow-l2-reaudit',
      },
      body: JSON.stringify(payload),
    }
  );
  return res.status;
}

(async () => {
  for (const skill of batch) {
    try {
      const status = await triggerOne(skill);
      if (status === 204) {
        console.log(`  ✓ ${skill.id}  →  ${skill.source.url}`);
        triggered++;
      } else if (status === 422) {
        // Workflow not configured or event_type mismatch — skip silently
        console.log(`  ⊘ ${skill.id}  →  HTTP ${status} (workflow config issue)`);
        skipped++;
      } else {
        console.log(`  ✗ ${skill.id}  →  HTTP ${status}`);
        failed++;
      }
    } catch (e) {
      console.log(`  ✗ ${skill.id}  →  ${e.message}`);
      failed++;
    }
    // GitHub Actions has a rate limit of ~15 dispatches per minute.
    // Sleep 5s between each to stay safely under it.
    await new Promise(r => setTimeout(r, 5000));
  }

  console.log(`\n=== L2 Re-Audit Summary ===`);
  console.log(`  Batch:      ${batch.length} (rotativo, offset ${start})`);
  console.log(`  Triggered:  ${triggered}`);
  console.log(`  Pinned-F03: ${pinned} (auditan SHA inmutable)`);
  console.log(`  Skipped:    ${skipped}`);
  console.log(`  Failed:     ${failed}`);
  console.log(`\nResults will appear in _data/l2_results/ as Actions completes.`);
  console.log(`Monitor: https://github.com/${REPO}/actions`);
  if (triggered === 0 && failed > 0) process.exit(1);
})().catch(e => {
  console.error('Fatal:', e);
  process.exit(1);
});
