<script setup lang="ts">
import { FURNISHING_LABEL, PROPERTY_TYPE_LABEL } from '~/composables/useFormat';

/** Filter state as it appears in the URL. Strings, so it round-trips cleanly. */
export interface FilterState {
  city: string;
  neighborhood: string;
  type: string;
  minRent: string;
  maxRent: string;
  bedrooms: string;
  bathrooms: string;
  furnishing: string;
  water: boolean;
  electricity: boolean;
  internet: boolean;
  parking: boolean;
  amenities: string[];
  availableOnly: boolean;
}

const props = defineProps<{ modelValue: FilterState }>();
const emit = defineEmits<{ (e: 'apply', value: FilterState): void; (e: 'reset'): void }>();

const { data: amenities } = useAmenities();
const draft = reactive<FilterState>({ ...props.modelValue, amenities: [...props.modelValue.amenities] });

watch(
  () => props.modelValue,
  (v) => Object.assign(draft, { ...v, amenities: [...v.amenities] }),
  { deep: true },
);

const amenityGroups = computed(() => {
  const groups = new Map<string, typeof amenities.value>();
  for (const a of amenities.value ?? []) {
    if (!groups.has(a.category)) groups.set(a.category, []);
    groups.get(a.category)!.push(a);
  }
  return [...groups.entries()];
});

/** Number of filters currently set (used to show "Clear all"). */
const activeCount = computed(() => {
  const d = props.modelValue;
  const text = [d.city, d.neighborhood, d.type, d.minRent, d.maxRent, d.bedrooms, d.bathrooms, d.furnishing];
  const flags = [d.water, d.electricity, d.internet, d.parking, d.availableOnly];
  return text.filter((v) => v !== '').length + flags.filter(Boolean).length + d.amenities.length;
});

function toggleAmenity(key: string) {
  const i = draft.amenities.indexOf(key);
  if (i >= 0) draft.amenities.splice(i, 1);
  else draft.amenities.push(key);
}

function apply() {
  emit('apply', { ...draft, amenities: [...draft.amenities] });
}

function reset() {
  emit('reset');
}

const inputClass = 'input';
</script>

<template>
  <form class="card space-y-7 p-6" @submit.prevent="apply">
    <div class="flex items-center justify-between">
      <h2 class="text-lg font-semibold">Filters</h2>
      <button
        v-if="activeCount"
        type="button"
        class="text-sm font-medium text-brand-700 hover:underline"
        @click="reset"
      >
        Clear all
      </button>
    </div>

    <fieldset class="space-y-4">
      <legend class="eyebrow mb-3">Where</legend>
      <div>
        <label class="label" for="f-city">City</label>
        <input
          id="f-city"
          v-model="draft.city"
          :class="inputClass"
          placeholder="e.g. Addis Ababa"
          autocomplete="off"
        />
      </div>
      <div>
        <label class="label" for="f-neighborhood">Neighbourhood</label>
        <input
          id="f-neighborhood"
          v-model="draft.neighborhood"
          :class="inputClass"
          placeholder="e.g. Bole"
          autocomplete="off"
        />
      </div>
    </fieldset>

    <fieldset class="space-y-4">
      <legend class="eyebrow mb-3">Budget (ETB / month)</legend>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="label" for="f-min">Min</label>
          <input id="f-min" v-model="draft.minRent" inputmode="numeric" :class="inputClass" placeholder="0" />
        </div>
        <div>
          <label class="label" for="f-max">Max</label>
          <input
            id="f-max"
            v-model="draft.maxRent"
            inputmode="numeric"
            :class="inputClass"
            placeholder="Any"
          />
        </div>
      </div>
    </fieldset>

    <fieldset class="space-y-4">
      <legend class="eyebrow mb-3">Home</legend>
      <div>
        <label class="label" for="f-type">Type</label>
        <select id="f-type" v-model="draft.type" :class="inputClass">
          <option value="">Any type</option>
          <option v-for="(label, key) in PROPERTY_TYPE_LABEL" :key="key" :value="key">{{ label }}</option>
        </select>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="label" for="f-bed">Bedrooms</label>
          <select id="f-bed" v-model="draft.bedrooms" :class="inputClass">
            <option value="">Any</option>
            <option v-for="n in [1, 2, 3, 4, 5]" :key="n" :value="String(n)">{{ n }}+</option>
          </select>
        </div>
        <div>
          <label class="label" for="f-bath">Bathrooms</label>
          <select id="f-bath" v-model="draft.bathrooms" :class="inputClass">
            <option value="">Any</option>
            <option v-for="n in [1, 2, 3]" :key="n" :value="String(n)">{{ n }}+</option>
          </select>
        </div>
      </div>
      <div>
        <label class="label" for="f-furn">Furnishing</label>
        <select id="f-furn" v-model="draft.furnishing" :class="inputClass">
          <option value="">Any</option>
          <option v-for="(label, key) in FURNISHING_LABEL" :key="key" :value="key">{{ label }}</option>
        </select>
      </div>
    </fieldset>

    <fieldset class="space-y-3">
      <legend class="eyebrow mb-3">Utilities</legend>
      <label class="flex items-center gap-3 text-sm"
        ><input v-model="draft.water" type="checkbox" class="check" /> Water</label
      >
      <label class="flex items-center gap-3 text-sm"
        ><input v-model="draft.electricity" type="checkbox" class="check" /> Electricity</label
      >
      <label class="flex items-center gap-3 text-sm"
        ><input v-model="draft.internet" type="checkbox" class="check" /> Internet</label
      >
      <label class="flex items-center gap-3 text-sm"
        ><input v-model="draft.parking" type="checkbox" class="check" /> Parking</label
      >
      <label class="flex items-center gap-3 text-sm"
        ><input v-model="draft.availableOnly" type="checkbox" class="check" /> Available now only</label
      >
    </fieldset>

    <fieldset v-if="amenityGroups.length" class="space-y-4">
      <legend class="eyebrow mb-3">Amenities</legend>
      <div v-for="[category, items] in amenityGroups" :key="category">
        <p class="mb-2 text-xs font-semibold text-stone-500">{{ category }}</p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="a in items"
            :key="a.key"
            type="button"
            :aria-pressed="draft.amenities.includes(a.key)"
            class="chip cursor-pointer transition"
            :class="draft.amenities.includes(a.key) ? '!bg-brand-700 !text-white' : 'hover:bg-stone-200'"
            @click="toggleAmenity(a.key)"
          >
            {{ a.name }}
          </button>
        </div>
      </div>
    </fieldset>

    <button type="submit" class="btn-primary w-full">Show homes</button>
  </form>
</template>

<style scoped>
.check {
  width: 1rem;
  height: 1rem;
  accent-color: var(--color-brand-700);
  border-radius: 0.25rem;
}
</style>
