<?php

namespace App\Http\Controllers\Api\Admin;

use App\Actions\Concepts\UploadConcept;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Middleware\EnforceSessionCap;
use App\Models\User;
use App\Queries\AdminConcepts;
use App\Support\ErrorCodes;
use App\Support\NodeCompat;
use App\Support\Uploads\ConceptImageValidator;
use App\Support\Uploads\UploadValidationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;

/**
 * Story 7.5a (D-05): `GET|POST /api/admin/projects/{id}/concepts` (`admin/projects/[id]/concepts/route.ts`). The origin
 * guard is global (RequireCanonicalOrigin) and runs first; then sign-in and admin (`RequireAdmin`). POST then checks,
 * in Next's order: the file (FILE_REQUIRED), the UUID v4 requestKey (REQUEST_KEY_REQUIRED), the image
 * (ConceptImageValidator: FILE_TOO_LARGE, INVALID_FILE_TYPE, FILE_SIGNATURE_MISMATCH, ...); the rest is UploadConcept.
 */
final class ConceptsController extends Controller
{
    private const REQUEST_KEY = '/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i';

    public function index(string $id): JsonResponse
    {
        return response()->json(AdminConcepts::for($id));
    }

    public function store(Request $request, string $id, ConceptImageValidator $validator, UploadConcept $upload): JsonResponse
    {
        $file = $request->file('file');
        $fields = [
            'uploadMode' => in_array($request->input('uploadMode'), ['replace', 'revision'], true) ? $request->input('uploadMode') : 'concept',
            'conceptId' => is_string($request->input('conceptId')) && self::text($request->input('conceptId')) !== null ? $request->input('conceptId') : null,
            'conceptNumber' => self::number($request->input('conceptNumber')),
            'notes' => self::text($request->input('notes')),
            'assetNotes' => self::text($request->input('assetNotes')),
        ];
        if (! $file instanceof UploadedFile || ! $file->isValid() || (int) $file->getSize() <= 0) {
            throw new ApiException('Image file is required', 400, ErrorCodes::FILE_REQUIRED, ['nextStep' => 'Upload an image file.']);
        }
        $requestKey = $request->input('requestKey');
        if (! is_string($requestKey) || preg_match(self::REQUEST_KEY, $requestKey) !== 1) {
            throw new ApiException('A stable UUID v4 requestKey is required', 400, ErrorCodes::REQUEST_KEY_REQUIRED);
        }
        try {
            $prepared = $validator->prepare((string) $file->getRealPath(), $file->getClientOriginalName(), $file->getClientMimeType(), (int) $file->getSize());
        } catch (UploadValidationException $e) {
            throw new ApiException($e->getMessage(), 400, $e->errorCode);
        }

        $admin = $request->attributes->get(EnforceSessionCap::USER); // RequireAdmin guarantees an admin User here

        return response()->json($upload($id, $admin instanceof User ? (string) $admin->id : '', $requestKey, $fields, $prepared));
    }

    /** `parseNotes`: a string, trimmed, or null when empty. */
    private static function text(mixed $raw): ?string
    {
        if (! is_string($raw)) {
            return null;
        }
        $value = NodeCompat::trimEnv($raw);

        return $value === '' ? null : $value;
    }

    /** `parseConceptNumber`: Number.parseInt(raw, 10), kept only when a positive integer. */
    private static function number(mixed $raw): ?int
    {
        if (! is_string($raw) || preg_match('/^\s*([+-]?\d+)/', $raw, $m) !== 1) {
            return null;
        }
        $value = (int) $m[1];

        return $value > 0 ? $value : null;
    }
}
