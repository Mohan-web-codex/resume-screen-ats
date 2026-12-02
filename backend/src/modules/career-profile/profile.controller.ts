import type { Request, Response } from "express";
import { z } from "zod";
import { HttpError, RequestValidationError, getUuidParam } from "../../utils/http.js";
import {
  profileEvaluationResponseSchema,
  profilePinHashSchema,
  enrichFromFileRequestSchema,
  syncProfileResponseSchema,
  userCareerProfileSchema,
  vaultDeleteResponseSchema,
  vaultProfileResponseSchema,
} from "./profile.schema.js";
import {
  buildProfileFromResume,
  deleteProfileVault,
  evaluateManualProfile,
  enrichProfileFromFile,
  getProfileVault,
  saveProfileVault,
  syncProfileToResume,
} from "./profile.service.js";

const apiKeySchema = z.string().trim().min(1).max(512);

function headerValue(request: Request, name: string): string | undefined {
  const value = request.headers[name];
  if (value === undefined) return undefined;
  if (Array.isArray(value)) throw new HttpError(400, `Invalid ${name} header.`);
  return value;
}

function optionalHeader(request: Request, name: string, schema: z.ZodType<string>): string | undefined {
  const value = headerValue(request, name);
  if (value === undefined) return undefined;
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new RequestValidationError(parsed.error.flatten());
  return parsed.data;
}

export async function fromResumeController(request: Request, response: Response): Promise<void> {
  const apiKey = optionalHeader(request, "x-gemini-api-key", apiKeySchema);
  response.status(200).json(profileEvaluationResponseSchema.parse(await buildProfileFromResume(
    getUuidParam(request.params.resumeId),
    request.body.existingProfile,
    apiKey,
  )));
}

export async function enrichFromFileController(request: Request, response: Response): Promise<void> {
  if (!request.file) throw new HttpError(400, "Select a file in the 'file' field.");
  const rawExisting = request.body.existingProfile;
  let existingProfile: unknown;
  if (typeof rawExisting === "string" && rawExisting.trim()) {
    try {
      existingProfile = JSON.parse(rawExisting);
    } catch {
      throw new RequestValidationError({ fieldErrors: { existingProfile: ["Must be valid JSON."] }, formErrors: [] });
    }
  } else if (rawExisting !== undefined && rawExisting !== "") {
    existingProfile = rawExisting;
  }
  const parsed = enrichFromFileRequestSchema.safeParse({ mode: request.body.mode, existingProfile });
  if (!parsed.success) throw new RequestValidationError(parsed.error.flatten());
  const apiKey = optionalHeader(request, "x-gemini-api-key", apiKeySchema);
  response.status(200).json(profileEvaluationResponseSchema.parse(await enrichProfileFromFile(
    request.file,
    parsed.data.mode,
    parsed.data.existingProfile,
    apiKey,
  )));
}

export async function evaluateProfileController(request: Request, response: Response): Promise<void> {
  response.status(200).json(profileEvaluationResponseSchema.parse(evaluateManualProfile(userCareerProfileSchema.parse(request.body))));
}

export async function syncProfileToResumeController(request: Request, response: Response): Promise<void> {
  response.status(201).json(syncProfileResponseSchema.parse(await syncProfileToResume(request.body)));
}

export async function saveProfileVaultController(request: Request, response: Response): Promise<void> {
  const profileId = getUuidParam(request.params.profileId);
  const pinHash = optionalHeader(request, "x-profile-pin-hash", profilePinHashSchema);
  const profile = await saveProfileVault(profileId, request.body, pinHash);
  response.status(200).json(vaultProfileResponseSchema.parse({ profile }));
}

export async function getProfileVaultController(request: Request, response: Response): Promise<void> {
  const profileId = getUuidParam(request.params.profileId);
  const pinHash = optionalHeader(request, "x-profile-pin-hash", profilePinHashSchema);
  response.status(200).json(vaultProfileResponseSchema.parse({ profile: await getProfileVault(profileId, pinHash) }));
}

export async function deleteProfileVaultController(request: Request, response: Response): Promise<void> {
  const profileId = getUuidParam(request.params.profileId);
  const pinHash = optionalHeader(request, "x-profile-pin-hash", profilePinHashSchema);
  await deleteProfileVault(profileId, pinHash);
  response.status(200).json(vaultDeleteResponseSchema.parse({ deleted: true }));
}
