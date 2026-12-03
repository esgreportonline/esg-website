interface LinkReportOwnerInput {
  readonly attach: (() => Promise<void>) | null;
  readonly claim: (() => Promise<void>) | null;
  readonly rearchive: () => Promise<unknown>;
}

async function attempt(action: (() => Promise<void>) | null): Promise<boolean> {
  if (action === null) {
    return false;
  }
  try {
    await action();
    return true;
  } catch {
    return false;
  }
}

export async function linkReportOwner({
  attach,
  claim,
  rearchive,
}: LinkReportOwnerInput): Promise<void> {
  if (await attempt(attach)) {
    return;
  }
  if (await attempt(claim)) {
    return;
  }
  const result = await rearchive();
  if (result === null) {
    throw new Error("Chưa lưu được báo cáo.");
  }
}
