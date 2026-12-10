// node check-voice.js : 모든 단계에 음성(dialogue 또는 voice)이 있는지 확인
globalThis.window = {};
require("./scenarios.js");
let missing = 0;
for (const [key, item] of Object.entries(window.DEMO_SCENARIOS)) {
  item.steps.forEach((step, i) => {
    if (!step.dialogue?.length && !step.voice) { missing++; console.log(`음성 없음: ${key} #${i} ${step.event[0]}`); }
  });
}
console.log(missing ? `${missing}개 단계에 음성이 없습니다.` : "모든 단계에 음성이 있습니다.");
process.exit(missing ? 1 : 0);
