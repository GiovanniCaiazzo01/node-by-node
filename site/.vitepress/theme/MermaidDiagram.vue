<script setup>
import { onMounted, ref, watch } from 'vue';
import { useData } from 'vitepress';

const props = defineProps({ code: { type: String, required: true } });
const { isDark } = useData();
const source = decodeURIComponent(props.code);
const svg = ref('');

async function render() {
  const { default: mermaid } = await import('mermaid');
  mermaid.initialize({ startOnLoad: false, theme: isDark.value ? 'dark' : 'neutral' });
  const id = `diagram-${Math.random().toString(36).slice(2)}`;
  ({ svg: svg.value } = await mermaid.render(id, source));
}

onMounted(render);
watch(isDark, render);
</script>

<template>
  <div v-if="svg" class="diagram" v-html="svg" />
  <pre v-else><code>{{ source }}</code></pre>
</template>

<style scoped>
.diagram { margin: 24px 0; overflow-x: auto; text-align: center; }
</style>
