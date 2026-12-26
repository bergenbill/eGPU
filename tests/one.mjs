import { boot } from './harness.mjs';
const t = await boot({ w: 640, h: 400 });
console.log(JSON.stringify(await t.ev(process.argv[2]))); console.log(t.errors); await t.shot('one'); await t.close();
