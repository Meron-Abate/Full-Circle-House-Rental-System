<script setup lang="ts">
import type { AmenityOption, NearbyKind, PropertyApi } from '~/types/property';
import { NEARBY_KIND_LABEL } from '~/types/property';
import { FURNISHING_LABEL, PROPERTY_TYPE_LABEL } from '~/composables/useFormat';

interface NearbyRow {
  kind: NearbyKind;
  name: string;
  distance: string;
}

/** One form for creating and editing a listing. Emits the same payload shape the API accepts. */
const props = defineProps<{ initial?: PropertyApi | null; busy?: boolean; submitLabel: string }>();
const emit = defineEmits<{ (e: 'submit', payload: Record<string, unknown>): void }>();

const { data: amenities } = useAmenities();
const money = /^\d{1,9}(\.\d{1,2})?$/;

const form = reactive({
  title: '',
  description: '',
  type: 'APARTMENT',
  bedrooms: '2',
  bathrooms: '1',
  sizeSqm: '',
  furnishing: 'UNFURNISHED',
  monthlyRent: '',
  advance: '',
  additionalChargesNote: '',
  rentalRequirements: '',
  water: false,
  electricity: false,
  internet: false,
  parking: false,
  availableFrom: '',
  city: 'Addis Ababa',
  neighborhood: '',
  streetAddress: '',
  landmark: '',
  latitude: '',
  longitude: '',
  amenities: [] as string[],
  neighbourhoodNotes: '',
  nearby: [] as NearbyRow[],
});

function addNearby() {
  form.nearby.push({ kind: 'SCHOOL', name: '', distance: '' });
}

function removeNearby(i: number) {
  form.nearby.splice(i, 1);
}

function load(p: PropertyApi | null | undefined) {
  if (!p) return;
  Object.assign(form, {
    title: p.title,
    description: p.description ?? '',
    type: p.type,
    bedrooms: String(p.bedrooms),
    bathrooms: String(p.bathrooms),
    sizeSqm: p.sizeSqm ? String(p.sizeSqm) : '',
    furnishing: p.furnishing,
    monthlyRent: p.monthlyRent,
    advance: p.advance,
    additionalChargesNote: p.additionalChargesNote ?? '',
    rentalRequirements: p.rentalRequirements ?? '',
    water: p.utilities.water,
    electricity: p.utilities.electricity,
    internet: p.utilities.internet,
    parking: p.utilities.parking,
    availableFrom: p.availableFrom ?? '',
    city: p.location?.city ?? 'Addis Ababa',
    neighborhood: p.location?.neighborhood ?? '',
    streetAddress: p.location?.streetAddress ?? '',
    landmark: p.location?.landmark ?? '',
    latitude: p.location?.latitude != null ? String(p.location.latitude) : '',
    longitude: p.location?.longitude != null ? String(p.location.longitude) : '',
    amenities: p.amenities.map((a) => a.key),
    neighbourhoodNotes: p.neighbourhoodNotes ?? '',
    nearby: p.nearbyPlaces.map((n) => ({
      kind: n.kind,
      name: n.name,
      distance: n.distanceM != null ? String(n.distanceM) : '',
    })),
  });
}

watch(() => props.initial, load, { immediate: true });

const errors = ref<string[]>([]);

function toggle(key: string) {
  const i = form.amenities.indexOf(key);
  if (i >= 0) form.amenities.splice(i, 1);
  else form.amenities.push(key);
}

function validate(): boolean {
  const e: string[] = [];
  if (form.title.trim().length < 5) e.push('Title needs at least 5 characters');
  if (!money.test(form.monthlyRent)) e.push('Monthly rent must be an amount in ETB, e.g. 15000');
  if (form.advance && !money.test(form.advance)) e.push('Advance must be an amount in ETB, e.g. 30000');
  if (form.neighborhood.trim().length < 2) e.push('Neighbourhood is required');
  for (const row of form.nearby) {
    if (row.name.trim().length < 2) e.push('Every nearby place needs a name');
    if (row.distance && !/^\d{1,5}$/.test(row.distance)) e.push('Nearby distances are in metres, e.g. 800');
  }
  if (form.city.trim().length < 2) e.push('City is required');
  if (form.latitude && (Number(form.latitude) < -90 || Number(form.latitude) > 90))
    e.push('Latitude must be between -90 and 90');
  if (form.longitude && (Number(form.longitude) < -180 || Number(form.longitude) > 180))
    e.push('Longitude must be between -180 and 180');
  errors.value = e;
  return e.length === 0;
}

function submit() {
  if (!validate()) return;
  const num = (v: string) => (v === '' ? undefined : Number(v));
  emit('submit', {
    title: form.title.trim(),
    description: form.description.trim() || undefined,
    type: form.type,
    bedrooms: Number(form.bedrooms),
    bathrooms: Number(form.bathrooms),
    sizeSqm: num(form.sizeSqm),
    furnishing: form.furnishing,
    monthlyRent: form.monthlyRent,
    advance: form.advance || '0',
    additionalChargesNote: form.additionalChargesNote.trim() || undefined,
    rentalRequirements: form.rentalRequirements.trim() || undefined,
    waterAvailable: form.water,
    electricityAvailable: form.electricity,
    internetAvailable: form.internet,
    parkingAvailable: form.parking,
    availableFrom: form.availableFrom || undefined,
    location: {
      city: form.city.trim(),
      neighborhood: form.neighborhood.trim(),
      streetAddress: form.streetAddress.trim() || undefined,
      landmark: form.landmark.trim() || undefined,
      latitude: num(form.latitude),
      longitude: num(form.longitude),
    },
    amenityKeys: form.amenities,
    neighbourhoodNotes: form.neighbourhoodNotes.trim() || undefined,
    nearbyPlaces: form.nearby
      .filter((row) => row.name.trim().length >= 2)
      .map((row) => ({
        kind: row.kind,
        name: row.name.trim(),
        distanceM: row.distance ? Number(row.distance) : undefined,
      })),
  });
}
</script>

<template>
  <form class="space-y-8" novalidate @submit.prevent="submit">
    <div v-if="errors.length" class="alert-error" role="alert">
      <p class="font-semibold">Please fix these first:</p>
      <ul class="mt-1 list-disc pl-5">
        <li v-for="e in errors" :key="e">{{ e }}</li>
      </ul>
    </div>

    <fieldset class="card grid gap-5 p-6 sm:grid-cols-2">
      <legend class="eyebrow mb-2">The home</legend>
      <div class="sm:col-span-2">
        <label class="label" for="l-title">Title</label>
        <input
          id="l-title"
          v-model="form.title"
          class="input"
          placeholder="Bright two-bedroom near Bole Road"
        />
      </div>
      <div class="sm:col-span-2">
        <label class="label" for="l-desc">Description</label>
        <textarea id="l-desc" v-model="form.description" rows="4" maxlength="4000" class="input" />
      </div>
      <div>
        <label class="label" for="l-type">Type</label>
        <select id="l-type" v-model="form.type" class="input">
          <option v-for="(label, key) in PROPERTY_TYPE_LABEL" :key="key" :value="key">{{ label }}</option>
        </select>
      </div>
      <div>
        <label class="label" for="l-furn">Furnishing</label>
        <select id="l-furn" v-model="form.furnishing" class="input">
          <option v-for="(label, key) in FURNISHING_LABEL" :key="key" :value="key">{{ label }}</option>
        </select>
      </div>
      <div class="grid grid-cols-3 gap-3 sm:col-span-2">
        <div>
          <label class="label" for="l-bed">Bedrooms</label>
          <input id="l-bed" v-model="form.bedrooms" inputmode="numeric" class="input" />
        </div>
        <div>
          <label class="label" for="l-bath">Bathrooms</label>
          <input id="l-bath" v-model="form.bathrooms" inputmode="numeric" class="input" />
        </div>
        <div>
          <label class="label" for="l-size">Size (m²)</label>
          <input id="l-size" v-model="form.sizeSqm" inputmode="numeric" class="input" />
        </div>
      </div>
    </fieldset>

    <fieldset class="card grid gap-5 p-6 sm:grid-cols-2">
      <legend class="eyebrow mb-2">Price (ETB)</legend>
      <div>
        <label class="label" for="l-rent">Monthly rent</label>
        <input id="l-rent" v-model="form.monthlyRent" inputmode="decimal" class="input" placeholder="15000" />
      </div>
      <div>
        <label class="label" for="l-adv">Advance payment</label>
        <input id="l-adv" v-model="form.advance" inputmode="decimal" class="input" placeholder="30000" />
      </div>
      <div class="sm:col-span-2">
        <label class="label" for="l-charges">Additional charges</label>
        <textarea
          id="l-charges"
          v-model="form.additionalChargesNote"
          rows="2"
          maxlength="1000"
          class="input"
          placeholder="e.g. water and generator fees, if any"
        />
      </div>
      <div class="sm:col-span-2">
        <label class="label" for="l-req">Rental requirements</label>
        <textarea id="l-req" v-model="form.rentalRequirements" rows="2" maxlength="2000" class="input" />
      </div>
    </fieldset>

    <fieldset class="card grid gap-5 p-6 sm:grid-cols-2">
      <legend class="eyebrow mb-2">Where</legend>
      <div>
        <label class="label" for="l-city">City</label>
        <input id="l-city" v-model="form.city" class="input" />
      </div>
      <div>
        <label class="label" for="l-nb">Neighbourhood</label>
        <input id="l-nb" v-model="form.neighborhood" class="input" placeholder="Bole" />
      </div>
      <div class="sm:col-span-2">
        <label class="label" for="l-street"
          >Street address <span class="font-normal text-stone-400">(shared only after a viewing)</span></label
        >
        <input id="l-street" v-model="form.streetAddress" class="input" />
      </div>
      <div class="sm:col-span-2">
        <label class="label" for="l-landmark">Landmark</label>
        <input id="l-landmark" v-model="form.landmark" class="input" placeholder="Opposite the bakery" />
      </div>
      <div>
        <label class="label" for="l-lat">Latitude</label>
        <input id="l-lat" v-model="form.latitude" inputmode="decimal" class="input" placeholder="8.9995" />
      </div>
      <div>
        <label class="label" for="l-lng">Longitude</label>
        <input id="l-lng" v-model="form.longitude" inputmode="decimal" class="input" placeholder="38.7896" />
      </div>
      <p class="text-xs text-stone-500 sm:col-span-2">
        Coordinates place the home on the map. The exact address is kept private until a viewing is arranged.
      </p>
    </fieldset>

    <fieldset class="card space-y-5 p-6">
      <legend class="eyebrow mb-2">Around the home</legend>
      <div>
        <label class="label" for="l-nbnotes">About the neighbourhood</label>
        <textarea
          id="l-nbnotes"
          v-model="form.neighbourhoodNotes"
          rows="3"
          maxlength="2000"
          class="input"
          placeholder="Quiet street, close to the main road, active market on weekends"
        />
      </div>
      <div class="space-y-3">
        <p class="text-sm font-semibold text-ink-700">Nearby schools, health, markets and transport</p>
        <div v-for="(row, i) in form.nearby" :key="i" class="grid gap-2 sm:grid-cols-[10rem_1fr_8rem_auto]">
          <select v-model="row.kind" class="input" :aria-label="`Place ${i + 1} type`">
            <option v-for="(label, key) in NEARBY_KIND_LABEL" :key="key" :value="key">{{ label }}</option>
          </select>
          <input v-model="row.name" class="input" placeholder="Name" :aria-label="`Place ${i + 1} name`" />
          <input
            v-model="row.distance"
            inputmode="numeric"
            class="input"
            placeholder="Metres"
            :aria-label="`Place ${i + 1} distance in metres`"
          />
          <button type="button" class="btn-secondary" @click="removeNearby(i)">Remove</button>
        </div>
        <button type="button" class="btn-secondary" @click="addNearby">Add a nearby place</button>
      </div>
    </fieldset>

    <fieldset class="card space-y-4 p-6">
      <legend class="eyebrow mb-2">Utilities and availability</legend>
      <div class="grid gap-3 sm:grid-cols-4">
        <label class="flex items-center gap-2 text-sm"
          ><input v-model="form.water" type="checkbox" class="check" /> Water</label
        >
        <label class="flex items-center gap-2 text-sm"
          ><input v-model="form.electricity" type="checkbox" class="check" /> Electricity</label
        >
        <label class="flex items-center gap-2 text-sm"
          ><input v-model="form.internet" type="checkbox" class="check" /> Internet</label
        >
        <label class="flex items-center gap-2 text-sm"
          ><input v-model="form.parking" type="checkbox" class="check" /> Parking</label
        >
      </div>
      <div class="max-w-xs">
        <label class="label" for="l-avail">Available from</label>
        <input id="l-avail" v-model="form.availableFrom" type="date" class="input" />
      </div>
    </fieldset>

    <fieldset v-if="amenities?.length" class="card space-y-4 p-6">
      <legend class="eyebrow mb-2">Amenities</legend>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="a in (amenities ?? []) as AmenityOption[]"
          :key="a.key"
          type="button"
          :aria-pressed="form.amenities.includes(a.key)"
          class="chip cursor-pointer"
          :class="form.amenities.includes(a.key) ? '!bg-brand-700 !text-white' : 'hover:bg-stone-200'"
          @click="toggle(a.key)"
        >
          {{ a.name }}
        </button>
      </div>
    </fieldset>

    <div class="flex justify-end">
      <button type="submit" class="btn-primary" :disabled="busy">{{ busy ? 'Saving…' : submitLabel }}</button>
    </div>
  </form>
</template>

<style scoped>
.check {
  width: 1rem;
  height: 1rem;
  accent-color: var(--color-brand-700);
}
</style>
