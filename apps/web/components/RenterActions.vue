<script setup lang="ts">
import type { SavedRow } from '~/types/renter';
import type { Paginated } from '~/types/property';

/** Save, enquire and apply, shown on a listing page. Adapts to who is looking. */
const props = defineProps<{ propertyId: string; reference: string; title: string; isAvailable: boolean }>();

const { user, isSignedIn, authed, errorMessage } = useAuth();
const route = useRoute();

const isRenter = computed(() => (user.value?.roles ?? []).includes('RENTER'));
const confirmed = computed(() => user.value?.status === 'ACTIVE');
const hasPhone = computed(() => !!user.value?.phone);
const signInTo = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }));

/* ---- saved state ---- */
const saved = ref(false);
const savedBusy = ref(false);

async function loadSaved() {
  if (!isSignedIn.value || !isRenter.value) return;
  try {
    const list = await authed<Paginated<SavedRow>>('/renters/me/saved?pageSize=100');
    saved.value = list.items.some((r) => r.property.id === props.propertyId);
  } catch {
    saved.value = false;
  }
}

async function toggleSave() {
  savedBusy.value = true;
  try {
    if (saved.value) await authed(`/properties/${props.propertyId}/save`, { method: 'DELETE' });
    else await authed(`/properties/${props.propertyId}/save`, { method: 'POST', body: {} });
    saved.value = !saved.value;
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'We could not update your saved homes.') };
  } finally {
    savedBusy.value = false;
  }
}

/* ---- viewing request ---- */
const viewFrom = ref('');
const viewTo = ref('');
const viewNote = ref('');
const viewBusy = ref(false);

async function requestViewing() {
  message.value = null;
  if (!viewFrom.value || !viewTo.value) {
    message.value = { kind: 'error', text: 'Choose the earliest and latest time you can come.' };
    return;
  }
  viewBusy.value = true;
  try {
    await authed(`/properties/${props.propertyId}/viewings`, {
      method: 'POST',
      body: {
        from: new Date(viewFrom.value).toISOString(),
        to: new Date(viewTo.value).toISOString(),
        note: viewNote.value.trim() || undefined,
      },
    });
    viewFrom.value = '';
    viewTo.value = '';
    viewNote.value = '';
    message.value = { kind: 'ok', text: 'Request sent. Our team will propose a time and tell you here.' };
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'We could not send your viewing request.') };
  } finally {
    viewBusy.value = false;
  }
}

/* ---- enquiry ---- */
const enquiry = ref('');
const enquiryBusy = ref(false);
const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);

async function sendEnquiry() {
  message.value = null;
  if (enquiry.value.trim().length < 10) {
    message.value = { kind: 'error', text: 'Write at least 10 characters so the team can help.' };
    return;
  }
  enquiryBusy.value = true;
  try {
    await authed(`/properties/${props.propertyId}/inquiries`, {
      method: 'POST',
      body: { message: enquiry.value.trim() },
    });
    enquiry.value = '';
    message.value = { kind: 'ok', text: 'Sent. Our team will reply to you shortly.' };
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'We could not send your enquiry.') };
  } finally {
    enquiryBusy.value = false;
  }
}

/* ---- application ---- */
const applyNote = ref('');
const applyBusy = ref(false);
const applied = ref(false);
const applyOpen = ref(false);

async function apply() {
  message.value = null;
  applyBusy.value = true;
  try {
    await authed(`/properties/${props.propertyId}/applications`, {
      method: 'POST',
      body: { message: applyNote.value.trim() || undefined },
    });
    applied.value = true;
    applyOpen.value = false;
    message.value = { kind: 'ok', text: 'Application sent. Track it from your dashboard.' };
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'We could not send your application.') };
  } finally {
    applyBusy.value = false;
  }
}

onMounted(loadSaved);
</script>

<template>
  <div class="space-y-3">
    <!-- Signed out -->
    <div v-if="!isSignedIn" class="rounded-2xl bg-sand-100 p-4 text-sm text-stone-700">
      <p class="font-semibold text-stone-900">Want to save, ask or apply?</p>
      <p class="mt-1">Sign in or create a free account. It only takes a minute.</p>
      <div class="mt-3 flex gap-2">
        <NuxtLink :to="signInTo" class="btn-primary !px-4 !py-2 text-xs">Sign in</NuxtLink>
        <NuxtLink to="/register" class="btn-secondary !px-4 !py-2 text-xs">Create account</NuxtLink>
      </div>
    </div>

    <!-- Signed in, not a renter (for example a landlord) -->
    <p v-else-if="!isRenter" class="rounded-2xl bg-sand-100 p-4 text-sm text-stone-600">
      You are signed in with a landlord account. Renter actions are available from a renter account.
    </p>

    <template v-else>
      <div
        v-if="!confirmed"
        class="rounded-2xl border border-terra-500/30 bg-terra-500/5 p-4 text-sm text-stone-700"
      >
        <p class="font-semibold text-stone-900">Confirm your email to continue</p>
        <p class="mt-1">We need a confirmed email before you can send an enquiry or request a review.</p>
        <NuxtLink to="/account" class="mt-2 inline-block font-semibold text-brand-700 hover:underline"
          >Go to account →</NuxtLink
        >
      </div>

      <button
        type="button"
        class="btn-secondary w-full"
        :aria-pressed="saved"
        :disabled="savedBusy"
        @click="toggleSave"
      >
        {{ saved ? '★ Saved' : '☆ Save this home' }}
      </button>

      <div
        v-if="!hasPhone"
        class="rounded-2xl bg-sand-100 p-4 text-sm text-stone-700"
      >
        <p class="font-semibold text-stone-900">Add a mobile number to send requests</p>
        <p class="mt-1">The team needs a way to reach you about viewings and reviews.</p>
        <NuxtLink to="/account" class="mt-2 inline-block font-semibold text-brand-700 hover:underline"
          >Add it on your account →</NuxtLink
        >
      </div>

      <div class="space-y-4 rounded-2xl border border-stone-200 bg-white p-4">
        <div v-if="isAvailable" class="space-y-3">
          <p class="font-semibold text-stone-900">Ask to see this home</p>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="label" :for="`vfrom-${propertyId}`">Earliest</label>
              <input :id="`vfrom-${propertyId}`" v-model="viewFrom" type="datetime-local" class="input" />
            </div>
            <div>
              <label class="label" :for="`vto-${propertyId}`">Latest</label>
              <input :id="`vto-${propertyId}`" v-model="viewTo" type="datetime-local" class="input" />
            </div>
          </div>
          <input
            v-model="viewNote"
            class="input"
            placeholder="Anything we should know (optional)"
            aria-label="Viewing note"
          />
          <button
            type="button"
            class="btn-primary w-full"
            :disabled="viewBusy || !hasPhone"
            @click="requestViewing"
          >
            {{ viewBusy ? 'Sending…' : 'Request a viewing' }}
          </button>
          <p class="text-xs text-stone-500">
            Our team arranges the time with the landlord and confirms it with you.
          </p>
        </div>

        <div v-if="confirmed">
          <label class="label" :for="`enquiry-${propertyId}`">Ask about this home</label>
          <textarea
            :id="`enquiry-${propertyId}`"
            v-model="enquiry"
            rows="3"
            maxlength="1000"
            class="input"
            placeholder="e.g. Is it available for a viewing this weekend?"
          />
          <button
            type="button"
            class="btn-secondary mt-2 w-full"
            :disabled="enquiryBusy || !hasPhone"
            @click="sendEnquiry"
          >
            {{ enquiryBusy ? 'Sending…' : 'Send enquiry' }}
          </button>
        </div>

        <div v-if="confirmed" class="border-t border-stone-100 pt-4">
          <p v-if="applied" class="text-sm font-semibold text-brand-800">✓ You have applied for this home</p>
          <template v-else-if="isAvailable">
            <button v-if="!applyOpen" type="button" class="btn-primary w-full" :disabled="!hasPhone" @click="applyOpen = true">
              Request review
            </button>
            <div v-else class="space-y-3">
              <label class="label" :for="`apply-${propertyId}`">A note for the team (optional)</label>
              <p class="text-xs text-stone-500">The team reviews your request and contacts you at the phone number on your account.</p>
              <textarea
                :id="`apply-${propertyId}`"
                v-model="applyNote"
                rows="2"
                maxlength="1000"
                class="input"
                placeholder="When could you move in?"
              />
              <div class="flex gap-2">
                <button type="button" class="btn-primary flex-1" :disabled="applyBusy" @click="apply">
                  {{ applyBusy ? 'Sending…' : 'Send request' }}
                </button>
                <button type="button" class="btn-secondary" @click="applyOpen = false">Cancel</button>
              </div>
              <p class="text-xs text-stone-500">Your passport is sent with the application, as it is now.</p>
            </div>
          </template>
          <p v-else class="text-sm text-stone-500">This home is not available right now.</p>
        </div>
      </div>
    </template>

    <p
      v-if="message"
      :class="
        message.kind === 'ok' ? 'rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900' : 'alert-error'
      "
      role="status"
    >
      {{ message.text }}
    </p>
  </div>
</template>
