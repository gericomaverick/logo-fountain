<?php

namespace App\Queries;

use App\Domain\ProjectStatus;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * D-01: the admin project list and the admin queue (Next `api/admin/projects/route.ts` and `app/admin/page.tsx` +
 * `lib/admin-dashboard.ts`), in a fixed number of queries whatever the project count. `list` is the JSON contract
 * (status filter, newest first, latest order, stuck flags); `queue` is the dashboard the page computes in Next:
 * display status, sections, urgency score and the unread flags for one admin.
 */
final class AdminQueue
{
    private const array NEEDS_ACTION = ['BRIEF_SUBMITTED', 'CONCEPTS_READY', 'ON_HOLD'];

    private const array DELIVERED = ['DELIVERED', 'CANCELLED', 'REFUNDED'];

    /** @return array<int, array<string, mixed>> */
    public static function list(?string $status): array
    {
        $rows = self::baseRows($status);
        $orders = self::latestOrders(array_map(fn (array $r) => $r['id'], $rows));

        return array_map(function (array $r) use ($orders) {
            $order = $orders[$r['id']] ?? null;
            $reason = self::stuckReason($order);

            return [
                'id' => $r['id'], 'status' => $r['status'], 'packageCode' => $r['package_code'], 'clientName' => $r['client_name'],
                'latestOrder' => $order === null ? null : [
                    'id' => $order['id'], 'status' => $order['status'],
                    'stripeCheckoutSessionId' => $order['stripe_checkout_session_id'], 'createdAt' => $order['created_at'],
                ],
                'stuck' => $reason !== null, 'stuckReason' => $reason,
            ];
        }, $rows);
    }

    /** @return array{sections: array<string, array<int, array<string, mixed>>>, counts: array<string, int>, unreadMessages: int} */
    public static function queue(string $adminId, ?string $status): array
    {
        $rows = self::baseRows($status);
        /** @var array<int, string> $ids */
        $ids = array_map(fn (array $r) => $r['id'], $rows);
        $orders = self::latestOrders($ids);
        $pending = DB::table('revision_requests')->whereIn('project_id', $ids)->where('status', '!=', 'delivered')
            ->groupBy('project_id')->selectRaw('project_id, count(*) as n')->pluck('n', 'project_id');
        $approved = DB::table('concepts')->whereIn('project_id', $ids)->where('status', 'approved')->distinct()->pluck('project_id')->flip();
        $finals = DB::table('file_assets')->whereIn('project_id', $ids)->where('kind', 'final_zip')->distinct()->pluck('project_id')->flip();
        $briefs = DB::table('project_briefs')->whereIn('project_id', $ids)->orderBy('project_id')->orderByDesc('version')
            ->selectRaw('distinct on (project_id) project_id, answers')->pluck('answers', 'project_id');
        $messages = DB::table('messages')->whereIn('project_id', $ids)->where('kind', '!=', 'system')
            ->groupBy('project_id')->selectRaw('project_id, max(created_at) as latest')->pluck('latest', 'project_id');
        $concepts = DB::table('concepts')->whereIn('project_id', $ids)->whereIn('status', ['published', 'approved'])
            // Next's computeLatestConceptActivityAt: a concept's activity is max(created_at, updated_at).
            ->groupBy('project_id')->selectRaw('project_id, max(greatest(created_at, updated_at)) as latest')->pluck('latest', 'project_id');
        $comments = DB::table('concept_comments')->whereIn('project_id', $ids)
            ->groupBy('project_id')->selectRaw('project_id, max(created_at) as latest')->pluck('latest', 'project_id');
        $reads = DB::table('project_read_states')->where('user_id', $adminId)->whereIn('project_id', $ids)->get()->keyBy('project_id');
        $contacts = self::contacts(array_values(array_unique(array_map(fn (array $r) => $r['client_id'], $rows))));

        $sections = ['needs-action' => [], 'in-progress' => [], 'delivered' => []];
        $unread = 0;
        foreach ($rows as $r) {
            $id = $r['id'];
            $latestMessage = self::at($messages[$id] ?? null);
            $seenMessages = self::at($reads[$id]->last_seen_messages_at ?? null);
            $hasNewMessages = $latestMessage !== null && ($seenMessages === null || $latestMessage->greaterThan($seenMessages));
            $latestConcept = self::max(self::at($concepts[$id] ?? null), self::at($comments[$id] ?? null));
            $seenConcepts = self::at($reads[$id]->last_seen_concepts_at ?? null);
            $hasNewConcepts = $latestConcept !== null && ($seenConcepts === null || $latestConcept->greaterThan($seenConcepts));
            $hasApproved = isset($approved[$id]);
            $status = ProjectStatus::display($r['status'], $hasApproved, isset($finals[$id]));
            $feedback = is_numeric($pending[$id] ?? null) ? (int) $pending[$id] : 0;
            $reason = self::stuckReason($orders[$id] ?? null);
            $needsAction = $feedback > 0 || $hasNewMessages;
            $section = $needsAction ? 'needs-action' : self::section($status);
            $answers = isset($briefs[$id]) && is_string($briefs[$id]) ? json_decode($briefs[$id], true) : null;
            $brand = is_array($answers) && is_string($answers['brandName'] ?? null) ? trim($answers['brandName']) : '';
            $activity = self::max(self::max(self::at($r['updated_at']), $latestMessage), $latestConcept);
            $score = $feedback * 100 + ($hasNewMessages ? 60 : 0) + ($hasNewConcepts ? 20 : 0) + ($reason !== null ? 50 : 0);
            $unread += $hasNewMessages ? 1 : 0;

            $chips = [];
            if ($feedback > 0) {
                $chips[] = ['kind' => 'feedback', 'count' => $feedback];
            }
            if ($hasNewMessages) {
                $chips[] = ['kind' => 'messages'];
            }
            if ($hasNewConcepts) {
                $chips[] = ['kind' => 'concepts'];
            }
            if ($reason !== null) {
                $chips[] = ['kind' => 'stuck', 'reason' => $reason];
            }

            $sections[$section][] = [
                'id' => $id, 'status' => $status, 'overviewStatus' => ProjectStatus::overviewBadge($r['status'], $hasApproved, isset($finals[$id])),
                'packageCode' => $r['package_code'], 'name' => $brand !== '' ? $brand : null, 'clientName' => $r['client_name'],
                'clientContact' => $contacts[$r['client_id']] ?? null,
                'pendingFeedbackCount' => $feedback, 'hasNewMessages' => $hasNewMessages, 'hasNewConcepts' => $hasNewConcepts,
                'stuck' => $reason !== null, 'stuckReason' => $reason, 'chips' => $chips, 'urgency' => $score,
                'latestActivityAt' => $activity?->utc()->format('Y-m-d\TH:i:s.v\Z'),
                // Opening an item lands on the section that needs action (pending feedback → the concepts thread).
                'href' => $feedback > 0 ? "/admin/projects/{$id}/concepts#pending-feedback" : "/admin/projects/{$id}",
                '_activity' => $activity?->getTimestampMs() ?? 0,
            ];
        }

        $counts = [];
        foreach ($sections as $key => &$items) {
            // Stable, like Next's Array.sort over a newest-created-first list: ties keep that order.
            usort($items, fn (array $a, array $b) => [$b['urgency'], $b['_activity']] <=> [$a['urgency'], $a['_activity']]);
            foreach ($items as &$item) {
                unset($item['_activity']);
            }
            unset($item);
            $counts[$key] = count($items);
        }
        unset($items);

        return ['sections' => $sections, 'counts' => $counts, 'unreadMessages' => $unread];
    }

    /** @return array<int, array{id: string, status: string, package_code: mixed, client_id: string, updated_at: mixed, client_name: mixed}> */
    private static function baseRows(?string $status): array
    {
        $q = DB::table('projects')->join('clients', 'clients.id', '=', 'projects.client_id')
            ->select('projects.id', 'projects.status', 'projects.package_code', 'projects.client_id', 'projects.updated_at', 'clients.name as client_name')
            ->orderByDesc('projects.created_at')->orderBy('projects.id');
        if ($status !== null && $status !== '') {
            $q->where('projects.status', $status);
        }

        return $q->get()->map(fn ($r) => [
            'id' => (string) $r->id, 'status' => (string) $r->status, 'package_code' => $r->package_code, 'client_id' => (string) $r->client_id,
            'updated_at' => $r->updated_at, 'client_name' => $r->client_name,
        ])->all();
    }

    /**
     * @param  array<int, string>  $ids
     * @return array<string, array<string, mixed>>
     */
    private static function latestOrders(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        $out = [];
        foreach (DB::table('project_orders')->whereIn('project_id', $ids)->orderBy('project_id')->orderByDesc('created_at')->orderByDesc('id')
            ->selectRaw('distinct on (project_id) id, project_id, status, stripe_checkout_session_id, created_at')->get() as $o) {
            $out[$o->project_id] = ['id' => $o->id, 'status' => $o->status, 'stripe_checkout_session_id' => $o->stripe_checkout_session_id,
                'created_at' => CarbonImmutable::parse($o->created_at)->utc()->format('Y-m-d\TH:i:s.v\Z')];
        }

        return $out;
    }

    /**
     * The owner's (else first member's) name and email per client, as the page shows next to the client name.
     *
     * @param  array<int, string>  $clientIds
     * @return array<string, array{name: string, email: string}>
     */
    private static function contacts(array $clientIds): array
    {
        if ($clientIds === []) {
            return [];
        }
        $out = [];
        $rows = DB::table('client_memberships as m')->join('profiles as p', 'p.id', '=', 'm.user_id')->whereIn('m.client_id', $clientIds)
            ->orderBy('m.created_at')->orderBy('m.id')->get(['m.client_id', 'm.role', 'p.email', 'p.first_name', 'p.last_name']);
        foreach ($rows as $m) {
            $primary = $out[$m->client_id] ?? null;
            if ($primary !== null && ($primary['_owner'] || strtolower($m->role) !== 'owner')) {
                continue;
            }
            $name = trim(implode(' ', array_filter([$m->first_name, $m->last_name])));
            $out[$m->client_id] = ['name' => $name !== '' ? $name : $m->email, 'email' => $m->email, '_owner' => strtolower($m->role) === 'owner'];
        }

        return array_map(fn (array $c) => ['name' => $c['name'], 'email' => $c['email']], $out);
    }

    /** @param  array<string, mixed>|null  $order */
    private static function stuckReason(?array $order): ?string
    {
        return match (true) {
            $order === null => 'Missing order record (webhook likely never fulfilled).',
            $order['status'] === 'NEEDS_CONTACT' => 'Order needs contact (no purchaser email provisioned).',
            $order['status'] !== 'FULFILLED' => 'Order status is '.(is_string($order['status']) ? $order['status'] : '').'.',
            default => null,
        };
    }

    private static function section(string $status): string
    {
        return in_array($status, self::NEEDS_ACTION, true) ? 'needs-action' : (in_array($status, self::DELIVERED, true) ? 'delivered' : 'in-progress');
    }

    private static function at(mixed $v): ?CarbonImmutable
    {
        return is_string($v) ? CarbonImmutable::parse($v) : null;
    }

    private static function max(?CarbonImmutable $a, ?CarbonImmutable $b): ?CarbonImmutable
    {
        return $a === null ? $b : ($b === null || $a->greaterThan($b) ? $a : $b);
    }
}
