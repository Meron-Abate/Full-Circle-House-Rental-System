<script setup lang="ts">
/**
 * Negotiation and rental agreement for one application. The same panel serves the renter, the
 * landlord and the team; what each can do follows from their role, and the API enforces it again.
 */
const props = defineProps<{ applicationId: string; role: 'RENTER' | 'LANDLORD' | 'TEAM' }>();

const { authed, openFile, errorMessage } = useAuth();

interface Entry {
  id: string;
  kind: 'MESSAGE' | 'OFFER';
  authorRole: 'RENTER' | 'LANDLORD' | 'TEAM';
  authorName: string;
  body: string | null;
  offer: {
    rent: string | null;
    advance: string | null;
    months: number | null;
    status: string;
    respondedAt: string | null;
  } | null;
  createdAt: string;
}
interface Thread {
  applicationId: string;
  status: string;
  agreement: { id: string; status: string } | null;
  negotiationOpen: boolean;
  entries: Entry[];
}
interface Agreement {
  id: string;
  reference: string;
  status: string;
  version: number;
  yourRole: string;
  property: { reference: string; title: string };
  parties: { landlord: string; renter: string };
  terms: {
    monthlyRent: string;
    advance: string;
    leaseMonths: number | null;
    startDate: string | null;
    paymentTerms: string | null;
    responsibilities: string | null;
    terminationTerms: string | null;
  };
  missingTerms: string[];
  approvalsForCurrentVersion: string[];
  signedForCurrentVersion: string[];
  advance: { expected: string; outstanding: string };
  payments: {
    id: string;
    kind: string;
    amount: string;
    paidOn: string;
    method: string;
    reference: string | null;
  }[];
  handover: {
    handoverDate: string;
    keysHandedOver: number;
    electricityReading: string | null;
    waterReading: string | null;
    notes: string | null;
    landlordConfirmed: boolean;
    renterConfirmed: boolean;
  } | null;
  attachments: { id: string; kind: string; mimeType: string; sizeBytes: number; createdAt: string }[];
  versions: { version: number; reason: string; createdAt: string }[];
  cancelReason: string | null;
}

const thread = ref<Thread | null>(null);
const agreement = ref<Agreement | null>(null);
const loading = ref(true);
const loadError = ref<string | null>(null);
const message = ref<{ kind: 'ok' | 'error'; text: string } | null>(null);
const busy = ref(false);

const partyRole = computed(() => (props.role === 'TEAM' ? 'COMPANY' : props.role));

async function load() {
  loadError.value = null;
  try {
    thread.value = await authed<Thread>(`/negotiations/${props.applicationId}`);
    agreement.value = thread.value.agreement
      ? await authed<Agreement>(`/agreements/${thread.value.agreement.id}`)
      : null;
  } catch (err) {
    loadError.value = errorMessage(err, 'We could not load the negotiation.');
  } finally {
    loading.value = false;
  }
}

onMounted(load);

async function run(fn: () => Promise<unknown>, done: string) {
  message.value = null;
  busy.value = true;
  try {
    await fn();
    message.value = { kind: 'ok', text: done };
    await load();
  } catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'That could not be done. Please try again.') };
    if ((err as { statusCode?: number }).statusCode === 409) await load();
  } finally {
    busy.value = false;
  }
}

/* ---- negotiation ---- */
const chat = ref('');
const offer = reactive({ rent: '', advance: '', months: '', note: '' });
const money = /^\d{1,9}(\.\d{1,2})?$/;

function sendMessage() {
  if (chat.value.trim().length < 1) return;
  void run(
    () =>
      authed(`/negotiations/${props.applicationId}/messages`, {
        method: 'POST',
        body: { body: chat.value.trim() },
      }).then(() => (chat.value = '')),
    'Message sent.',
  );
}

function sendOffer() {
  if (offer.rent && !money.test(offer.rent))
    return void (message.value = { kind: 'error', text: 'Rent must be an amount in ETB.' });
  if (offer.advance && !money.test(offer.advance))
    return void (message.value = { kind: 'error', text: 'Advance must be an amount in ETB.' });
  const body: Record<string, unknown> = {};
  if (offer.rent) body.rent = offer.rent;
  if (offer.advance) body.advance = offer.advance;
  if (offer.months) body.months = Number(offer.months);
  if (offer.note.trim()) body.note = offer.note.trim();
  if (!body.rent && !body.advance && !body.months)
    return void (message.value = { kind: 'error', text: 'Enter a rent, an advance or a lease length.' });
  void run(
    () =>
      authed(`/negotiations/${props.applicationId}/offers`, { method: 'POST', body }).then(() => {
        offer.rent = offer.advance = offer.months = offer.note = '';
      }),
    'Offer sent.',
  );
}

function canAnswer(e: Entry): boolean {
  if (!e.offer || e.offer.status !== 'OPEN') return false;
  if (props.role === 'TEAM') return false;
  return e.authorRole !== props.role;
}

function respond(e: Entry, accept: boolean) {
  void run(
    () =>
      authed(`/negotiations/${props.applicationId}/offers/${e.id}/respond`, {
        method: 'POST',
        body: { accept },
      }),
    accept ? 'Offer accepted. The terms are updated.' : 'Offer declined.',
  );
}

const OFFER_LABEL: Record<string, string> = {
  OPEN: 'Waiting for an answer',
  ACCEPTED: 'Accepted',
  REJECTED: 'Declined',
  SUPERSEDED: 'Replaced by a newer offer',
  WITHDRAWN: 'Withdrawn',
};

/* ---- agreement: parties ---- */
const typedName = ref('');
const approvedByMe = computed(
  () =>
    agreement.value?.approvalsForCurrentVersion.includes(props.role === 'TEAM' ? '' : props.role) ?? false,
);
const signedByMe = computed(
  () => agreement.value?.signedForCurrentVersion.includes(partyRole.value) ?? false,
);

function approve() {
  void run(
    () => authed(`/agreements/${agreement.value!.id}/approve`, { method: 'POST' }),
    'Thanks. You have approved this version.',
  );
}

function sign() {
  if (typedName.value.trim().length < 2) {
    message.value = { kind: 'error', text: 'Type your full name to sign.' };
    return;
  }
  void run(
    () =>
      authed(`/agreements/${agreement.value!.id}/sign`, {
        method: 'POST',
        body: { typedName: typedName.value.trim() },
      }).then(() => (typedName.value = '')),
    'Signed.',
  );
}

function confirmHandover() {
  void run(
    () => authed(`/agreements/${agreement.value!.id}/handover/confirm`, { method: 'POST' }),
    'Handover confirmed.',
  );
}

function viewDocument() {
  void openFile(`/agreements/${agreement.value!.id}/document`).catch(() => {
    message.value = { kind: 'error', text: 'The agreement could not be opened.' };
  });
}

const attachKind = ref('SIGNED_COPY');
const attachInput = ref<HTMLInputElement | null>(null);

async function uploadAttachment() {
  const file = attachInput.value?.files?.[0];
  if (!file)
    return void (message.value = { kind: 'error', text: 'Choose a file first (PDF, JPEG, PNG or WebP).' });
  const form = new FormData();
  form.append('kind', attachKind.value);
  form.append('file', file);
  void run(async () => {
    await authed(`/agreements/${agreement.value!.id}/attachments`, { method: 'POST', form });
    if (attachInput.value) attachInput.value.value = '';
  }, 'File added.');
}

function openAttachment(id: string) {
  void openFile(`/agreements/${agreement.value!.id}/attachments/${id}/file`).catch(() => {
    message.value = { kind: 'error', text: 'That file could not be opened.' };
  });
}

const STATUS_LABEL: Record<string, string> = {
  DRAFTING: 'Being prepared by our team',
  UNDER_REVIEW: 'Waiting for both parties to approve',
  SIGNING: 'Ready to sign',
  SIGNED: 'Signed by all parties',
  ACTIVE: 'Active',
  CANCELLED: 'Cancelled',
};

/* ---- team controls ---- */
const teamTerms = reactive({
  monthlyRent: '',
  advance: '',
  leaseMonths: '',
  startDate: '',
  paymentTerms: '',
  responsibilities: '',
  terminationTerms: '',
  reason: '',
});
const payment = reactive({
  kind: 'ADVANCE',
  amount: '',
  paidOn: '',
  method: 'BANK_TRANSFER',
  reference: '',
  note: '',
});
const handover = reactive({ handoverDate: '', keys: '2', electricity: '', water: '', notes: '' });
const cancelReason = ref('');

watch(
  () => agreement.value?.terms,
  (t) => {
    if (!t) return;
    Object.assign(teamTerms, {
      monthlyRent: t.monthlyRent,
      advance: t.advance,
      leaseMonths: t.leaseMonths ? String(t.leaseMonths) : '',
      startDate: t.startDate ?? '',
      paymentTerms: t.paymentTerms ?? '',
      responsibilities: t.responsibilities ?? '',
      terminationTerms: t.terminationTerms ?? '',
    });
  },
  { immediate: true },
);

function createAgreement() {
  void run(
    () => authed(`/agreements/from-application/${props.applicationId}`, { method: 'POST' }),
    'Agreement prepared. Now complete the terms.',
  );
}

function saveTerms() {
  if (teamTerms.reason.trim().length < 3)
    return void (message.value = {
      kind: 'error',
      text: 'Say briefly why the terms changed (at least 3 characters).',
    });
  const body: Record<string, unknown> = { reason: teamTerms.reason.trim() };
  if (teamTerms.monthlyRent) body.monthlyRent = teamTerms.monthlyRent;
  if (teamTerms.advance) body.advance = teamTerms.advance;
  if (teamTerms.leaseMonths) body.leaseMonths = Number(teamTerms.leaseMonths);
  if (teamTerms.startDate) body.startDate = new Date(teamTerms.startDate).toISOString();
  body.paymentTerms = teamTerms.paymentTerms;
  body.responsibilities = teamTerms.responsibilities;
  body.terminationTerms = teamTerms.terminationTerms;
  void run(
    () =>
      authed(`/agreements/${agreement.value!.id}/terms`, { method: 'PUT', body }).then(
        () => (teamTerms.reason = ''),
      ),
    'Terms saved as a new version.',
  );
}

function submitForReview() {
  void run(
    () => authed(`/agreements/${agreement.value!.id}/submit`, { method: 'POST' }),
    'Sent for both parties to approve.',
  );
}

function recordPayment() {
  if (!money.test(payment.amount) || !payment.paidOn)
    return void (message.value = { kind: 'error', text: 'Enter the amount (ETB) and the date paid.' });
  void run(
    () =>
      authed(`/agreements/${agreement.value!.id}/payments`, {
        method: 'POST',
        body: {
          ...payment,
          paidOn: new Date(payment.paidOn).toISOString(),
          reference: payment.reference || undefined,
          note: payment.note || undefined,
        },
      }).then(() => {
        payment.amount = payment.reference = payment.note = '';
      }),
    'Payment recorded.',
  );
}

function recordHandover() {
  if (!handover.handoverDate)
    return void (message.value = { kind: 'error', text: 'Choose the handover date.' });
  void run(
    () =>
      authed(`/agreements/${agreement.value!.id}/handover`, {
        method: 'POST',
        body: {
          handoverDate: new Date(handover.handoverDate).toISOString(),
          keysHandedOver: Number(handover.keys),
          electricityReading: handover.electricity || undefined,
          waterReading: handover.water || undefined,
          notes: handover.notes || undefined,
        },
      }),
    'Handover recorded. Both parties now confirm it.',
  );
}

function cancelAgreement() {
  if (cancelReason.value.trim().length < 5)
    return void (message.value = { kind: 'error', text: 'Give a reason (at least 5 characters).' });
  void run(
    () =>
      authed(`/agreements/${agreement.value!.id}/cancel`, {
        method: 'POST',
        body: { reason: cancelReason.value.trim() },
      }),
    'Agreement cancelled.',
  );
}

const teamCanEditTerms = computed(() =>
  ['DRAFTING', 'UNDER_REVIEW', 'SIGNING'].includes(agreement.value?.status ?? ''),
);
const canCancel = computed(() =>
  ['DRAFTING', 'UNDER_REVIEW', 'SIGNING'].includes(agreement.value?.status ?? ''),
);

function fmtDate(iso: string | null | undefined): string {
  return iso
    ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : '';
}
</script>

<template>
  <div class="space-y-8">
    <div v-if="loading" class="space-y-3" aria-busy="true"><div class="skeleton h-24 rounded-2xl" /></div>
    <div v-else-if="loadError" class="alert-error" role="alert">
      {{ loadError }}
      <button type="button" class="ml-2 font-semibold underline" @click="load">Try again</button>
    </div>

    <template v-else-if="thread">
      <div
        v-if="message"
        :class="
          message.kind === 'ok' ? 'rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900' : 'alert-error'
        "
        role="status"
      >
        {{ message.text }}
      </div>

      <!-- Negotiation -->
      <section class="card space-y-5 p-6" aria-labelledby="neg-title">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 id="neg-title" class="text-2xl">Negotiation</h2>
          <span v-if="!thread.negotiationOpen" class="chip">Opens once the application is accepted</span>
        </div>

        <p v-if="thread.entries.length === 0" class="text-sm text-stone-500">No messages or offers yet.</p>
        <ol v-else class="space-y-4">
          <li
            v-for="e in thread.entries"
            :key="e.id"
            class="rounded-2xl p-4"
            :class="e.authorRole === role ? 'ml-8 bg-brand-50' : 'mr-8 bg-sand-100'"
          >
            <p class="text-xs font-semibold text-stone-500">
              {{ e.authorName }} · {{ e.kind === 'OFFER' ? 'Offer' : 'Message' }} · {{ fmtDate(e.createdAt) }}
            </p>
            <p v-if="e.body" class="mt-1 whitespace-pre-line text-sm text-stone-800">{{ e.body }}</p>
            <div v-if="e.offer" class="mt-2 grid gap-1 text-sm text-stone-800 sm:grid-cols-4">
              <p v-if="e.offer.rent"><span class="text-stone-500">Rent</span> {{ e.offer.rent }} ETB</p>
              <p v-if="e.offer.advance">
                <span class="text-stone-500">Advance</span> {{ e.offer.advance }} ETB
              </p>
              <p v-if="e.offer.months">
                <span class="text-stone-500">Lease</span> {{ e.offer.months }} months
              </p>
              <p class="font-medium">{{ OFFER_LABEL[e.offer.status] ?? e.offer.status }}</p>
            </div>
            <div v-if="canAnswer(e)" class="mt-3 flex gap-2">
              <button
                type="button"
                class="btn-primary !px-4 !py-2 text-xs"
                :disabled="busy"
                @click="respond(e, true)"
              >
                Accept
              </button>
              <button
                type="button"
                class="btn-secondary !px-4 !py-2 text-xs"
                :disabled="busy"
                @click="respond(e, false)"
              >
                Decline
              </button>
            </div>
          </li>
        </ol>

        <div
          v-if="
            thread.negotiationOpen &&
            !(agreement && ['SIGNED', 'ACTIVE', 'CANCELLED'].includes(agreement.status))
          "
          class="space-y-4 border-t border-stone-100 pt-5"
        >
          <div>
            <label class="label" for="chat">Message the team and the other party</label>
            <textarea
              id="chat"
              v-model="chat"
              rows="2"
              maxlength="2000"
              class="input"
              placeholder="Write a message. Contact details are not shared here."
            />
            <button type="button" class="btn-secondary mt-2" :disabled="busy" @click="sendMessage">
              Send message
            </button>
          </div>
          <fieldset class="grid gap-3 rounded-2xl bg-sand-100 p-4 sm:grid-cols-4">
            <legend class="eyebrow col-span-full mb-1">Make an offer</legend>
            <div>
              <label class="label" for="o-rent">Rent (ETB)</label
              ><input id="o-rent" v-model="offer.rent" inputmode="decimal" class="input" />
            </div>
            <div>
              <label class="label" for="o-adv">Advance (ETB)</label
              ><input id="o-adv" v-model="offer.advance" inputmode="decimal" class="input" />
            </div>
            <div>
              <label class="label" for="o-months">Lease (months)</label
              ><input id="o-months" v-model="offer.months" inputmode="numeric" class="input" />
            </div>
            <div>
              <label class="label" for="o-note">Note</label
              ><input id="o-note" v-model="offer.note" class="input" />
            </div>
            <div class="sm:col-span-4">
              <button type="button" class="btn-primary" :disabled="busy" @click="sendOffer">
                Send offer
              </button>
            </div>
          </fieldset>
        </div>
      </section>

      <!-- Agreement -->
      <section v-if="agreement" class="card space-y-6 p-6" aria-labelledby="agr-title">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="text-xs text-stone-500">{{ agreement.reference }} · version {{ agreement.version }}</p>
            <h2 id="agr-title" class="text-2xl">Rental agreement</h2>
            <p class="text-sm text-stone-600">{{ STATUS_LABEL[agreement.status] ?? agreement.status }}</p>
          </div>
          <button type="button" class="btn-secondary" @click="viewDocument">View agreement</button>
        </div>

        <dl class="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt class="text-stone-500">Landlord</dt>
            <dd class="font-semibold">{{ agreement.parties.landlord }}</dd>
          </div>
          <div>
            <dt class="text-stone-500">Renter</dt>
            <dd class="font-semibold">{{ agreement.parties.renter }}</dd>
          </div>
          <div>
            <dt class="text-stone-500">Home</dt>
            <dd class="font-semibold">{{ agreement.property.title }}</dd>
          </div>
          <div>
            <dt class="text-stone-500">Monthly rent</dt>
            <dd class="font-semibold">{{ agreement.terms.monthlyRent }} ETB</dd>
          </div>
          <div>
            <dt class="text-stone-500">Advance</dt>
            <dd class="font-semibold">
              {{ agreement.advance.expected }} ETB ({{ agreement.advance.outstanding }} ETB outstanding)
            </dd>
          </div>
          <div>
            <dt class="text-stone-500">Lease</dt>
            <dd class="font-semibold">
              {{ agreement.terms.leaseMonths ?? '—' }} months from
              {{ agreement.terms.startDate ?? 'a date to be set' }}
            </dd>
          </div>
        </dl>

        <p
          v-if="agreement.status === 'CANCELLED' && agreement.cancelReason && role === 'TEAM'"
          class="text-sm text-stone-600"
        >
          Reason: {{ agreement.cancelReason }}
        </p>

        <!-- Approve -->
        <div
          v-if="agreement.status === 'UNDER_REVIEW' && role !== 'TEAM'"
          class="rounded-2xl bg-sand-100 p-4"
        >
          <p class="font-semibold text-stone-900">Review the terms</p>
          <p class="mt-1 text-sm text-stone-600">
            Open the agreement, read it, then approve. Changes are made through the team.
          </p>
          <button
            v-if="!approvedByMe"
            type="button"
            class="btn-primary mt-3"
            :disabled="busy"
            @click="approve"
          >
            I approve these terms
          </button>
          <p v-else class="mt-3 text-sm font-semibold text-brand-800">
            You have approved this version. Waiting for the other party.
          </p>
        </div>

        <!-- Sign -->
        <div
          v-if="agreement.status === 'SIGNING' && !signedByMe"
          class="rounded-2xl bg-sand-100 p-4 space-y-3"
        >
          <p class="font-semibold text-stone-900">Sign the agreement</p>
          <p class="text-sm text-stone-600">
            Type your full name exactly as it appears on your account. This is a manual signature, so please
            also sign the printed copy and attach it below.
          </p>
          <div class="flex flex-col gap-3 sm:flex-row">
            <input
              v-model="typedName"
              class="input"
              :placeholder="role === 'TEAM' ? 'Your name' : 'Your full name'"
              aria-label="Typed signature"
            />
            <button type="button" class="btn-primary shrink-0" :disabled="busy" @click="sign">Sign</button>
          </div>
        </div>
        <p
          v-else-if="agreement.status === 'SIGNING' && signedByMe"
          class="text-sm font-semibold text-brand-800"
        >
          You have signed. Waiting for the other signatures.
        </p>

        <!-- Handover -->
        <div v-if="agreement.handover" class="rounded-2xl bg-sand-100 p-4 space-y-2 text-sm">
          <p class="font-semibold text-stone-900">
            Handover on {{ fmtDate(agreement.handover.handoverDate) }}
          </p>
          <p class="text-stone-700">
            Keys: {{ agreement.handover.keysHandedOver
            }}<span v-if="agreement.handover.electricityReading">
              · Electricity meter: {{ agreement.handover.electricityReading }}</span
            ><span v-if="agreement.handover.waterReading">
              · Water meter: {{ agreement.handover.waterReading }}</span
            >
          </p>
          <p v-if="agreement.handover.notes" class="text-stone-700">{{ agreement.handover.notes }}</p>
          <p class="text-stone-600">
            Landlord confirmed: {{ agreement.handover.landlordConfirmed ? 'yes' : 'no' }} · Renter confirmed:
            {{ agreement.handover.renterConfirmed ? 'yes' : 'no' }}
          </p>
          <button
            v-if="
              role !== 'TEAM' &&
              agreement.status === 'SIGNED' &&
              !(role === 'LANDLORD'
                ? agreement.handover.landlordConfirmed
                : agreement.handover.renterConfirmed)
            "
            type="button"
            class="btn-primary mt-2"
            :disabled="busy"
            @click="confirmHandover"
          >
            I confirm the handover
          </button>
        </div>

        <!-- Payments -->
        <div v-if="agreement.payments.length" class="space-y-2">
          <p class="eyebrow">Payments recorded</p>
          <ul class="divide-y divide-stone-100 text-sm">
            <li v-for="p in agreement.payments" :key="p.id" class="flex flex-wrap justify-between gap-2 py-2">
              <span
                >{{ p.kind === 'ADVANCE' ? 'Advance' : p.kind === 'MONTHLY_RENT' ? 'Rent' : 'Other' }} ·
                {{ p.method.replace('_', ' ').toLowerCase()
                }}<span v-if="p.reference && role === 'TEAM'"> · ref {{ p.reference }}</span></span
              >
              <span class="font-semibold">{{ p.amount }} ETB · {{ fmtDate(p.paidOn) }}</span>
            </li>
          </ul>
        </div>

        <!-- Attachments -->
        <div class="space-y-3">
          <p class="eyebrow">Documents</p>
          <ul v-if="agreement.attachments.length" class="divide-y divide-stone-100 text-sm">
            <li v-for="a in agreement.attachments" :key="a.id" class="flex items-center justify-between py-2">
              <span
                >{{ a.kind.replace('_', ' ').toLowerCase() }} · {{ Math.round(a.sizeBytes / 1024) }} KB</span
              >
              <button type="button" class="text-brand-700 hover:underline" @click="openAttachment(a.id)">
                Open
              </button>
            </li>
          </ul>
          <div
            v-if="agreement.status !== 'CANCELLED'"
            class="flex flex-col gap-3 rounded-2xl bg-sand-100 p-4 sm:flex-row sm:items-end"
          >
            <div>
              <label class="label" for="att-kind">Type</label>
              <select id="att-kind" v-model="attachKind" class="input">
                <option value="SIGNED_COPY">Signed copy</option>
                <option value="ID_COPY">ID copy</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div class="flex-1">
              <label class="label" for="att-file">File</label>
              <input
                id="att-file"
                ref="attachInput"
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                class="input"
              />
            </div>
            <button type="button" class="btn-secondary" :disabled="busy" @click="uploadAttachment">
              Upload
            </button>
          </div>
        </div>

        <details class="text-sm text-stone-600">
          <summary class="cursor-pointer font-medium">
            Version history ({{ agreement.versions.length }})
          </summary>
          <ol class="mt-2 space-y-1">
            <li v-for="v in agreement.versions" :key="v.version">
              Version {{ v.version }} · {{ v.reason }} · {{ fmtDate(v.createdAt) }}
            </li>
          </ol>
        </details>
      </section>

      <!-- Team controls -->
      <section
        v-if="role === 'TEAM' && thread.status === 'ACCEPTED'"
        class="card space-y-6 p-6"
        aria-labelledby="team-title"
      >
        <h2 id="team-title" class="text-2xl">Team actions</h2>

        <div v-if="!agreement">
          <p class="mb-3 text-sm text-stone-600">
            Create the agreement from the accepted offer and the listing. You can then complete the terms.
          </p>
          <button type="button" class="btn-primary" :disabled="busy" @click="createAgreement">
            Prepare agreement
          </button>
        </div>

        <template v-else>
          <div v-if="teamCanEditTerms" class="space-y-4">
            <p class="font-semibold text-stone-900">Terms</p>
            <p v-if="agreement.missingTerms.length" class="text-sm text-terra-600">
              Still needed: {{ agreement.missingTerms.join(', ') }}.
            </p>
            <div class="grid gap-3 sm:grid-cols-3">
              <div>
                <label class="label" for="t-rent">Monthly rent (ETB)</label
                ><input id="t-rent" v-model="teamTerms.monthlyRent" class="input" />
              </div>
              <div>
                <label class="label" for="t-adv">Advance (ETB)</label
                ><input id="t-adv" v-model="teamTerms.advance" class="input" />
              </div>
              <div>
                <label class="label" for="t-months">Lease (months)</label
                ><input id="t-months" v-model="teamTerms.leaseMonths" class="input" inputmode="numeric" />
              </div>
              <div>
                <label class="label" for="t-start">Start date</label
                ><input id="t-start" v-model="teamTerms.startDate" type="date" class="input" />
              </div>
            </div>
            <div>
              <label class="label" for="t-pay">Payment terms</label
              ><textarea id="t-pay" v-model="teamTerms.paymentTerms" rows="2" class="input" />
            </div>
            <div>
              <label class="label" for="t-resp">Responsibilities</label
              ><textarea id="t-resp" v-model="teamTerms.responsibilities" rows="3" class="input" />
            </div>
            <div>
              <label class="label" for="t-term">Termination</label
              ><textarea id="t-term" v-model="teamTerms.terminationTerms" rows="2" class="input" />
            </div>
            <div>
              <label class="label" for="t-reason">Why are the terms changing?</label
              ><input
                id="t-reason"
                v-model="teamTerms.reason"
                class="input"
                placeholder="e.g. Agreed six-month lease with both parties"
              />
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn-secondary" :disabled="busy" @click="saveTerms">
                Save as new version
              </button>
              <button
                v-if="agreement.status === 'DRAFTING'"
                type="button"
                class="btn-primary"
                :disabled="busy"
                @click="submitForReview"
              >
                Send for both parties to approve
              </button>
            </div>
          </div>

          <div v-if="agreement.status === 'SIGNED' || agreement.status === 'ACTIVE'" class="space-y-4">
            <p class="font-semibold text-stone-900">Record a payment</p>
            <div class="grid gap-3 sm:grid-cols-3">
              <div>
                <label class="label" for="p-kind">Kind</label>
                <select id="p-kind" v-model="payment.kind" class="input">
                  <option value="ADVANCE">Advance</option>
                  <option value="MONTHLY_RENT">Monthly rent</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label class="label" for="p-amt">Amount (ETB)</label
                ><input id="p-amt" v-model="payment.amount" class="input" inputmode="decimal" />
              </div>
              <div>
                <label class="label" for="p-date">Date paid</label
                ><input id="p-date" v-model="payment.paidOn" type="date" class="input" />
              </div>
              <div>
                <label class="label" for="p-method">Method</label>
                <select id="p-method" v-model="payment.method" class="input">
                  <option value="BANK_TRANSFER">Bank transfer</option>
                  <option value="MOBILE_MONEY">Mobile money</option>
                  <option value="CASH">Cash</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label class="label" for="p-ref">Receipt reference</label
                ><input id="p-ref" v-model="payment.reference" class="input" />
              </div>
              <div>
                <label class="label" for="p-note">Note</label
                ><input id="p-note" v-model="payment.note" class="input" />
              </div>
            </div>
            <button type="button" class="btn-secondary" :disabled="busy" @click="recordPayment">
              Record payment
            </button>
          </div>

          <div v-if="agreement.status === 'SIGNED' && !agreement.handover" class="space-y-4">
            <p class="font-semibold text-stone-900">Record the handover</p>
            <div class="grid gap-3 sm:grid-cols-4">
              <div>
                <label class="label" for="h-date">Date</label
                ><input id="h-date" v-model="handover.handoverDate" type="date" class="input" />
              </div>
              <div>
                <label class="label" for="h-keys">Keys handed over</label
                ><input id="h-keys" v-model="handover.keys" class="input" inputmode="numeric" />
              </div>
              <div>
                <label class="label" for="h-elec">Electricity meter</label
                ><input id="h-elec" v-model="handover.electricity" class="input" />
              </div>
              <div>
                <label class="label" for="h-water">Water meter</label
                ><input id="h-water" v-model="handover.water" class="input" />
              </div>
            </div>
            <div>
              <label class="label" for="h-notes">Notes</label
              ><textarea id="h-notes" v-model="handover.notes" rows="2" class="input" />
            </div>
            <button type="button" class="btn-secondary" :disabled="busy" @click="recordHandover">
              Record handover
            </button>
          </div>

          <div v-if="canCancel" class="flex flex-wrap items-end gap-3 border-t border-stone-100 pt-5">
            <div class="min-w-[240px] flex-1">
              <label class="label" for="cx">Cancel this agreement</label>
              <input id="cx" v-model="cancelReason" class="input" placeholder="Reason" />
            </div>
            <button
              type="button"
              class="btn-secondary text-red-700"
              :disabled="busy"
              @click="cancelAgreement"
            >
              Cancel agreement
            </button>
          </div>
        </template>
      </section>
    </template>
  </div>
</template>
