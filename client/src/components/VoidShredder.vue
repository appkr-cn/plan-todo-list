<script setup>
defineProps({
  show: { type: Boolean, default: false },
});

// 纸屑：横向铺满进纸口，落点、角度、宽度各自错开，避免排队感
const strips = [
  { x: -96, w: 5, h: 66, y: 156, r: -9, d: 0.58 },
  { x: -81, w: 3, h: 58, y: 189, r: 13, d: 0.64 },
  { x: -66, w: 6, h: 72, y: 142, r: -14, d: 0.56 },
  { x: -51, w: 4, h: 60, y: 178, r: 7, d: 0.68 },
  { x: -38, w: 5, h: 68, y: 205, r: -5, d: 0.6 },
  { x: -24, w: 3, h: 54, y: 168, r: 16, d: 0.72 },
  { x: -10, w: 6, h: 74, y: 196, r: -12, d: 0.62 },
  { x: 4, w: 4, h: 62, y: 150, r: 6, d: 0.66 },
  { x: 18, w: 5, h: 70, y: 212, r: -8, d: 0.58 },
  { x: 32, w: 3, h: 56, y: 174, r: 12, d: 0.7 },
  { x: 46, w: 6, h: 64, y: 200, r: -16, d: 0.6 },
  { x: 60, w: 4, h: 74, y: 146, r: 9, d: 0.64 },
  { x: 74, w: 5, h: 58, y: 184, r: -6, d: 0.68 },
  { x: 88, w: 3, h: 68, y: 210, r: 15, d: 0.56 },
];
</script>

<template>
  <Teleport to="body">
    <div v-if="show" class="shred" aria-hidden="true">
      <div class="shred-stage">
        <span class="shred-feed">
          <span class="shred-paper">
            <i v-for="n in 4" :key="n" />
          </span>
        </span>
        <span class="shred-slot" />
        <span class="shred-strips">
          <i
            v-for="(s, i) in strips"
            :key="i"
            :style="{
              '--x': `${s.x}px`,
              '--y': `${s.y}px`,
              '--r': `${s.r}deg`,
              width: `${s.w}px`,
              height: `${s.h}px`,
              animationDelay: `${(0.98 + (s.d - 0.56) * 0.9).toFixed(2)}s`,
            }"
          />
        </span>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.shred {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  pointer-events: none;
}

.shred-stage {
  position: relative;
  width: 240px;
  height: 320px;
}

/* 进纸通道：底边就压在机器口上沿，纸从这里往下沉，多出来的被裁掉 */
.shred-feed {
  position: absolute;
  left: 50%;
  bottom: calc(50% + 5px);
  width: 164px;
  height: 96px;
  overflow: hidden;
  transform: translateX(-50%);
}

/* 纸片：落到位后停一下，再被一点点吃进去 */
.shred-paper {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 20px 16px 14px;
  border-radius: 3px;
  background: #fff;
  box-shadow: inset 0 0 0 1px rgba(17, 17, 16, 0.26);
  animation: shred-feed 2s cubic-bezier(0.4, 0.02, 0.35, 1) forwards;
}

/* 纸片左上那枚小色块，让它一眼像张票根 */
.shred-paper::before {
  content: '';
  position: absolute;
  top: 10px;
  left: 16px;
  width: 26px;
  height: 3px;
  background: var(--accent);
}

.shred-paper i {
  display: block;
  height: 2px;
  background: rgba(17, 17, 16, 0.2);
}

.shred-paper i:nth-child(1) {
  width: 42%;
  background: rgba(17, 17, 16, 0.55);
}

.shred-paper i:nth-child(2) {
  width: 78%;
}

.shred-paper i:nth-child(3) {
  width: 63%;
}

.shred-paper i:nth-child(4) {
  width: 34%;
}

@keyframes shred-feed {
  0% {
    transform: translateY(-74px);
  }
  26% {
    transform: translateY(0);
  }
  46% {
    transform: translateY(0);
  }
  100% {
    transform: translateY(96px);
  }
}

/* 机器口：纸面凹槽里一条刀缝，纸从这里被吃进去 */
.shred-slot {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 200px;
  height: 13px;
  border-radius: 2px;
  background: var(--bg-sink);
  box-shadow:
    inset 0 0 0 1px var(--line-strong),
    inset 0 1px 2px rgba(17, 17, 16, 0.08);
  transform: translate(-50%, -50%);
  animation: shred-slot 2s ease forwards;
}

.shred-slot::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 6px;
  right: 6px;
  height: 4px;
  border-radius: 1px;
  background:
    repeating-linear-gradient(90deg, rgba(252, 252, 247, 0.2) 0 1px, transparent 1px 5px),
    var(--text);
  transform: translateY(-50%);
}

@keyframes shred-slot {
  0%,
  10% {
    transform: translate(-50%, -50%) scaleY(0.4);
    opacity: 0;
  }
  20% {
    transform: translate(-50%, -50%) scaleY(1);
    opacity: 1;
  }
  90% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

.shred-strips {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
}

.shred-strips i {
  position: absolute;
  top: 0;
  border-radius: 1px;
  background: #fff;
  box-shadow:
    inset 0 0 0 1px rgba(17, 17, 16, 0.2),
    0 1px 2px rgba(17, 17, 16, 0.05);
  opacity: 0;
  animation: shred-strip 0.72s cubic-bezier(0.32, 0.6, 0.4, 1) forwards;
}

@keyframes shred-strip {
  0% {
    transform: translate(calc(-50% + var(--x)), 0) rotate(0deg);
    opacity: 0;
  }
  22% {
    opacity: 1;
  }
  100% {
    transform: translate(calc(-50% + var(--x) * 1.1), var(--y)) rotate(var(--r));
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .shred {
    display: none;
  }
}
</style>
