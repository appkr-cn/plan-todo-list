<script setup>
import { watch, onBeforeUnmount } from 'vue';
import Icon from './Icon.vue';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, default: '' },
  closeOnMask: { type: Boolean, default: true },
});

const emit = defineEmits(['update:modelValue', 'request-close']);

function lock(open) {
  document.body.style.overflow = open ? 'hidden' : '';
}

watch(
  () => props.modelValue,
  (open) => lock(open)
);

onBeforeUnmount(() => lock(false));

function onMask() {
  if (props.closeOnMask) emit('request-close');
}
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="modelValue" class="mask" @click.self="onMask" @touchmove.self.prevent>
        <section class="sheet" role="dialog" aria-modal="true">
          <header class="sheet-head">
            <h2 class="sheet-title">{{ title }}</h2>
            <button class="sheet-close" type="button" aria-label="关闭" @click="emit('request-close')">
              <Icon name="close" />
            </button>
          </header>

          <div class="sheet-body">
            <slot />
          </div>

          <footer v-if="$slots.footer" class="sheet-foot">
            <slot name="footer" />
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.mask {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(20, 20, 22, 0.34);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  overscroll-behavior: contain;
}

.sheet {
  display: flex;
  flex-direction: column;
  width: min(560px, 100%);
  max-height: 90vh;
  max-height: 90dvh;
  background: var(--bg-sheet);
  border-radius: var(--r-xl) var(--r-xl) 0 0;
  overflow: hidden;
  box-shadow: var(--shadow-sheet);
}

.sheet-head {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--sp-3);
  padding: var(--sp-5) var(--sp-5) var(--sp-3);
  flex: none;
}

.sheet-title {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.01em;
  text-align: center;
}

.sheet-close {
  position: absolute;
  top: 50%;
  right: calc(var(--sp-5) - 6px);
  transform: translateY(-50%);
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  color: var(--text-2);
  transition: background-color 0.16s var(--ease);
}

.sheet-close:hover {
  background: var(--bg-soft);
}

.sheet-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: 0 var(--sp-5) var(--sp-5);
}

.sheet-foot {
  flex: none;
  padding: var(--sp-3) var(--sp-5) calc(var(--sp-5) + env(safe-area-inset-bottom));
  background: var(--bg-card);
  box-shadow: 0 -1px 0 var(--line);
}

.sheet-enter-active,
.sheet-leave-active {
  transition: opacity 0.22s var(--ease);
}

.sheet-enter-active .sheet,
.sheet-leave-active .sheet {
  transform-origin: 50% 100%;
  transition: transform 0.4s cubic-bezier(0.22, 1.14, 0.34, 1);
}

.sheet-leave-active .sheet {
  transition-duration: 0.2s;
  transition-timing-function: var(--ease);
}

.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}

.sheet-enter-from .sheet,
.sheet-leave-to .sheet {
  transform: translateY(22px) scale(0.965);
}

@media (prefers-reduced-motion: reduce) {
  .sheet-enter-active .sheet,
  .sheet-leave-active .sheet {
    transition-duration: 0.01s;
  }

  .sheet-enter-from .sheet,
  .sheet-leave-to .sheet {
    transform: none;
  }
}

@media (min-width: 640px) {
  .mask {
    align-items: center;
  }

  .sheet {
    border-radius: var(--r-xl);
    max-height: 84vh;
  }

  .sheet-enter-active .sheet,
  .sheet-leave-active .sheet {
    transform-origin: 50% 50%;
  }
}
</style>
