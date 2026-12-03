<script setup lang="ts">
import type { DocumentRow, PassportSummary, PreferencesView } from '~/types/renter';
import type { AmenityOption } from '~/types/property';
import { DOCUMENT_KIND_LABEL, FURNISHING_LABEL, PROPERTY_TYPE_LABEL } from '~/composables/useFormat';

definePageMeta({ layout: 'portal' });
useSeoMeta({ title: 'My passport' });

const { ready } = useRequireSignIn();
const { authed, openFile, errorMessage } = useAuth();
const { data: amenities } = useAmenities();

const { data, loading, error, reload, start } = usePortalData((req) =>
  req<PassportSummary>('/renters/me/passport'),
);
watch(ready, (r) => r && start(), { immediate: true });

/* ---------- preferences form ---------- */

const form = reactive({
  householdSize: '',
  cities: '',
  neighborhoods: '',
  budgetMin: '',
  budgetMax: '',
  propertyTypes: [] as string[],
  minBedrooms: '',
  minBathrooms: '',
  furnishing: '',
  amenities: [] as string[],
  needsWater: false,
  needsElectricity: false,
  needsInternet: false,
  needsParking: false,
  moveInDate: '',
});

function fillForm(p: PreferencesView, householdSize: number | null) {
  form.householdSize = householdSize ? String(householdSize) : '';
  form.cities = p.preferredCities.join(', ');
  form.neighborhoods = p.preferredNeighborhoods.join(', ');
  form.budgetMin = p.budgetMin ?? '';
  form.budgetMax = p.budgetMax ?? '';
  form.propertyTypes = [...p.propertyTypes];
  form.minBedrooms = p.minBedrooms ? String(p.minBedrooms) : '';
  form.minBathrooms = p.minBathrooms ? String(p.minBathrooms) : '';
  form.furnishing = p.furnishingPreference ?? '';
  form.amenities = [...p.requiredAmenityKeys];
  form.needsWater = p.needsWater;
  form.needsElectricity = p.needsElectricity;
  form.needsInternet = p.needsInternet;
  form.needsParking = p.needsParking;
  form.moveInDate = p.expectedMoveInDate ?? '';
}

watch(
  () => data.value,
  (d) => d && fillForm(d.preferences, d.profile.householdSize),
  { immediate: true },
);

function toggle(list: string[], value: string) {
  const i = list.indexOf(value);
  if (i >= 0) list.splice(i, 1);
  else list.push(value);
}

const list = (s: string) =>
  s
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

const saving = ref(false);
const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);
const money = /^\d{1,9}(\.\d{1,2})?$/;

async function savePreferences() {
  message.value = null;
  if (form.budgetMin && !money.test(form.budgetMin))
    return fail('Enter the minimum budget in ETB, e.g. 8000');
  if (form.budgetMax && !money.test(form.budgetMax))
    return fail('Enter the maximum budget in ETB, e.g. 15000');
  if (form.householdSize && !/^\d{1,2}$/.test(form.householdSize))
    return fail('Household size must be a number');

  saving.value = true;
  try {
    if (form.householdSize) {
      await authed('/renters/me', { method: 'PATCH', body: { householdSize: Number(form.householdSize) } });
    }
    await authed('/renters/me/preferences', {
      method: 'PUT',
      body: {
        preferredCities: list(form.cities),
        preferredNeighborhoods: list(form.neighborhoods),
        budgetMin: form.budgetMin || undefined,
        budgetMax: form.budgetMax || undefined,
        propertyTypes: form.propertyTypes,
        minBedrooms: form.minBedrooms ? Number(form.minBedrooms) : undefined,
        minBathrooms: form.minBathrooms ? Number(form.minBathrooms) : undefined,
        furnishingPreference: form.furnishing || undefined,
        requiredAmenityKeys: form.amenities,
        needsWater: form.needsWater,
        needsElectricity: form.needsElectricity,
        needsInternet: form.needsInternet,
        needsParking: form.needsParking,
        expectedMoveInDate: form.moveInDate || undefined,
      },
    });
    message.value = { kind: 'ok', text: 'Saved. Your matches have been updated.' };
    await reload();
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'We could not save your passport.') };
  } finally {
    saving.value = false;
  }
}

function fail(text: string) {
  message.value = { kind: 'error', text };
}

/* ---------- documents ---------- */

const docKind = ref('IDENTITY_CARD');
const docFile = ref<File | null>(null);
const uploading = ref(false);
const docMessage = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

function onFile(e: Event) {
  docFile.value = (e.target as HTMLInputElement).files?.[0] ?? null;
}

async function upload() {
  docMessage.value = null;
  if (!docFile.value) {
    docMessage.value = { kind: 'error', text: 'Choose a file first (PDF, JPEG, PNG or WebP, up to 10 MB).' };
    return;
  }
  uploading.value = true;
  try {
    const formData = new FormData();
    formData.append('kind', docKind.value);
    formData.append('file', docFile.value);
    await authed('/renters/me/documents', { method: 'POST', form: formData });
    docFile.value = null;
    if (fileInput.value) fileInput.value.value = '';
    docMessage.value = { kind: 'ok', text: 'Uploaded. Our team will review it shortly.' };
    await reload();
  } catch (err) {
    docMessage.value = { kind: 'error', text: errorMessage(err, 'We could not upload that file.') };
  } finally {
    uploading.value = false;
  }
}

async function removeDoc(doc: DocumentRow) {
  docMessage.value = null;
  try {
    await authed(`/renters/me/documents/${doc.id}`, { method: 'DELETE' });
    await reload();
  } catch (err) {
    docMessage.value = { kind: 'error', text: errorMessage(err, 'That document could not be removed.') };
  }
}

async function openDoc(doc: DocumentRow) {
  docMessage.value = null;
  try {
    await openFile(`/renters/me/documents/${doc.id}/file`);
  } catch {
    docMessage.value = { kind: 'error', text: 'That document could not be opened.' };
  }
}
</script>

<template>
  <div v-if="!ready || loading" class="space-y-6" aria-busy="true">
    <div class="skeleton h-10 w-1/3 rounded" />
    <div class="skeleton h-80 rounded-2xl" />
  </div>

  <div v-else-if="error" class="alert-error" role="alert">
    {{ error }}
    <button type="button" class="ml-2 font-semibold underline" @click="reload()">Try again</button>
  </div>

  <div v-else-if="data" class="space-y-8">
    <header class="flex flex-wrap items-end justify-between gap-6">
      <div>
        <p class="eyebrow">Your renter passport</p>
        <h1 class="mt-2 text-4xl">Tell us about your search</h1>
        <p class="mt-3 max-w-2xl text-stone-600">
          Your passport is reused for every application, so you only fill it in once. Matches update as you
          change it.
        </p>
      </div>
      <div class="card flex items-center gap-4 p-4">
        <div
          class="relative grid h-14 w-14 place-items-center rounded-full bg-stone-100 text-sm font-semibold"
        >
          {{ data.completeness.percent }}%
        </div>
        <div class="text-sm">
          <p class="font-semibold text-stone-900">
            {{ data.completeness.complete ? 'Ready to apply' : 'Almost there' }}
          </p>
          <p class="text-stone-500">
            {{
              data.completeness.complete
                ? 'All the essentials are in place.'
                : `${data.completeness.missing.length} item(s) to add`
            }}
          </p>
        </div>
      </div>
    </header>

    <!-- Checklist -->
    <ul
      v-if="data.completeness.missing.length"
      class="card grid gap-2 p-5 text-sm sm:grid-cols-2"
      aria-label="Still to add"
    >
      <li
        v-for="item in data.completeness.missing"
        :key="item"
        class="flex items-center gap-2 text-stone-700"
      >
        <span class="h-2 w-2 rounded-full bg-terra-500" aria-hidden="true" />
        {{ item }}
      </li>
    </ul>

    <!-- Preferences -->
    <form class="card space-y-8 p-6 sm:p-8" novalidate @submit.prevent="savePreferences">
      <div
        v-if="message"
        :class="
          message.kind === 'ok' ? 'rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900' : 'alert-error'
        "
        role="status"
      >
        {{ message.text }}
      </div>

      <fieldset class="grid gap-5 sm:grid-cols-2">
        <legend class="eyebrow mb-4">Where and when</legend>
        <div>
          <label class="label" for="cities">Cities</label>
          <input id="cities" v-model="form.cities" class="input" placeholder="Addis Ababa" />
          <p class="mt-1 text-xs text-stone-500">Separate with commas. Leave empty to consider any city.</p>
        </div>
        <div>
          <label class="label" for="neighborhoods">Neighbourhoods</label>
          <input
            id="neighborhoods"
            v-model="form.neighborhoods"
            class="input"
            placeholder="Bole, Kazanchis"
          />
          <p class="mt-1 text-xs text-stone-500">Preferred areas add to the match score.</p>
        </div>
        <div>
          <label class="label" for="move-in">Expected move-in date</label>
          <input id="move-in" v-model="form.moveInDate" type="date" class="input" />
        </div>
        <div>
          <label class="label" for="household">Household size</label>
          <input
            id="household"
            v-model="form.householdSize"
            inputmode="numeric"
            class="input"
            placeholder="e.g. 3"
          />
        </div>
      </fieldset>

      <fieldset class="grid gap-5 sm:grid-cols-2">
        <legend class="eyebrow mb-4">Budget and home</legend>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="label" for="bmin">Min rent (ETB)</label>
            <input id="bmin" v-model="form.budgetMin" inputmode="numeric" class="input" placeholder="0" />
          </div>
          <div>
            <label class="label" for="bmax">Max rent (ETB)</label>
            <input id="bmax" v-model="form.budgetMax" inputmode="numeric" class="input" placeholder="Any" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="label" for="beds">Bedrooms (min)</label>
            <select id="beds" v-model="form.minBedrooms" class="input">
              <option value="">Any</option>
              <option v-for="n in [1, 2, 3, 4, 5]" :key="n" :value="String(n)">{{ n }}+</option>
            </select>
          </div>
          <div>
            <label class="label" for="baths">Bathrooms (min)</label>
            <select id="baths" v-model="form.minBathrooms" class="input">
              <option value="">Any</option>
              <option v-for="n in [1, 2, 3]" :key="n" :value="String(n)">{{ n }}+</option>
            </select>
          </div>
        </div>
        <div>
          <label class="label" for="furn">Furnishing</label>
          <select id="furn" v-model="form.furnishing" class="input">
            <option value="">No preference</option>
            <option v-for="(label, key) in FURNISHING_LABEL" :key="key" :value="key">{{ label }}</option>
          </select>
        </div>
        <div>
          <p class="label">Property types</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="(label, key) in PROPERTY_TYPE_LABEL"
              :key="key"
              type="button"
              :aria-pressed="form.propertyTypes.includes(key)"
              class="chip cursor-pointer"
              :class="form.propertyTypes.includes(key) ? '!bg-brand-700 !text-white' : 'hover:bg-stone-200'"
              @click="toggle(form.propertyTypes, key)"
            >
              {{ label }}
            </button>
          </div>
        </div>
      </fieldset>

      <fieldset class="space-y-4">
        <legend class="eyebrow mb-4">Must have</legend>
        <div class="grid gap-3 sm:grid-cols-4">
          <label class="flex items-center gap-2 text-sm"
            ><input v-model="form.needsWater" type="checkbox" class="check" /> Water</label
          >
          <label class="flex items-center gap-2 text-sm"
            ><input v-model="form.needsElectricity" type="checkbox" class="check" /> Electricity</label
          >
          <label class="flex items-center gap-2 text-sm"
            ><input v-model="form.needsInternet" type="checkbox" class="check" /> Internet</label
          >
          <label class="flex items-center gap-2 text-sm"
            ><input v-model="form.needsParking" type="checkbox" class="check" /> Parking</label
          >
        </div>
        <div v-if="amenities?.length">
          <p class="label">Amenities you need</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="a in (amenities ?? []) as AmenityOption[]"
              :key="a.key"
              type="button"
              :aria-pressed="form.amenities.includes(a.key)"
              class="chip cursor-pointer"
              :class="form.amenities.includes(a.key) ? '!bg-brand-700 !text-white' : 'hover:bg-stone-200'"
              @click="toggle(form.amenities, a.key)"
            >
              {{ a.name }}
            </button>
          </div>
        </div>
      </fieldset>

      <div class="flex justify-end">
        <button type="submit" class="btn-primary" :disabled="saving">
          {{ saving ? 'Saving…' : 'Save passport' }}
        </button>
      </div>
    </form>

    <!-- Documents -->
    <section class="card space-y-6 p-6 sm:p-8" aria-labelledby="docs-title">
      <div>
        <h2 id="docs-title" class="text-2xl">Documents</h2>
        <p class="mt-2 text-sm text-stone-600">
          Upload a PDF, JPEG, PNG or WebP up to 10 MB. Files are private and seen only by you and the team
          reviewing your application.
        </p>
      </div>

      <div
        v-if="docMessage"
        :class="
          docMessage.kind === 'ok' ? 'rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900' : 'alert-error'
        "
        role="status"
      >
        {{ docMessage.text }}
      </div>

      <form
        class="grid gap-4 rounded-2xl bg-sand-100 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        @submit.prevent="upload"
      >
        <div>
          <label class="label" for="doc-kind">Document type</label>
          <select id="doc-kind" v-model="docKind" class="input">
            <option v-for="(label, key) in DOCUMENT_KIND_LABEL" :key="key" :value="key">{{ label }}</option>
          </select>
        </div>
        <div>
          <label class="label" for="doc-file">File</label>
          <input
            id="doc-file"
            ref="fileInput"
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            class="input file:mr-3 file:rounded-full file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-sm"
            @change="onFile"
          />
        </div>
        <button type="submit" class="btn-primary" :disabled="uploading">
          {{ uploading ? 'Uploading…' : 'Upload' }}
        </button>
      </form>

      <p v-if="data.documents.length === 0" class="text-sm text-stone-500">No documents yet.</p>
      <ul v-else class="divide-y divide-stone-100">
        <li
          v-for="doc in data.documents"
          :key="doc.id"
          class="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="min-w-0">
            <p class="font-medium text-stone-900">{{ DOCUMENT_KIND_LABEL[doc.kind] ?? doc.kind }}</p>
            <p class="text-xs text-stone-500">
              Uploaded {{ formatDate(doc.createdAt) }} · {{ Math.round(doc.sizeBytes / 1024) }} KB
            </p>
            <p v-if="doc.decisionNote" class="mt-1 text-sm text-terra-600">{{ doc.decisionNote }}</p>
          </div>
          <div class="flex items-center gap-2">
            <StatusBadge :status="doc.status" kind="document" />
            <button type="button" class="btn-secondary !px-3 !py-1.5 text-xs" @click="openDoc(doc)">
              View
            </button>
            <button
              v-if="doc.status !== 'VERIFIED'"
              type="button"
              class="btn-secondary !px-3 !py-1.5 text-xs text-red-700"
              @click="removeDoc(doc)"
            >
              Remove
            </button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.check {
  width: 1rem;
  height: 1rem;
  accent-color: var(--color-brand-700);
}
</style>
