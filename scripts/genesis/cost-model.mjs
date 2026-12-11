// Published storage pricing plus explicit workload/FX assumptions. No billing changes.
export const PRICE_SOURCES = {
  checked: "2026-12-09",
  b2: "https://www.backblaze.com/cloud-storage/pricing",
  r2: "https://developers.cloudflare.com/r2/pricing/",
  cloudRun: "https://cloud.google.com/run/pricing",
};
export function estimateCosts({
  photographers,
  gbPerPhotographer = 100,
  monthlyDownloadGBPerPhotographer = 300,
  assumedINRPerUSD = 90,
  taxFraction = 0,
  otherAnnualUSD = null,
}) {
  for (const value of [
    photographers,
    gbPerPhotographer,
    monthlyDownloadGBPerPhotographer,
    assumedINRPerUSD,
    taxFraction,
  ])
    if (!Number.isFinite(value) || value < 0) throw Error("Invalid cost assumption");
  if (
    !Number.isInteger(photographers) ||
    photographers < 1 ||
    photographers > 100 ||
    assumedINRPerUSD <= 0 ||
    taxFraction > 1
  )
    throw Error("Invalid cost assumption");
  const storageGB = photographers * gbPerPhotographer,
    downloadsGB = photographers * monthlyDownloadGBPerPhotographer;
  const annualStorageUSD = (Math.max(0, storageGB - 10) / 1000) * 6.95 * 12;
  const annualEgressUSD = Math.max(0, downloadsGB - storageGB * 3) * 0.01 * 12;
  const knownUSD = annualStorageUSD + annualEgressUSD,
    revenueINR = photographers * 7499;
  const knownINR = knownUSD * assumedINRPerUSD * (1 + taxFraction);
  if (otherAnnualUSD !== null && (!Number.isFinite(otherAnnualUSD) || otherAnnualUSD < 0))
    throw Error("Invalid remaining costs");
  const total =
    otherAnnualUSD === null
      ? null
      : (knownUSD + otherAnnualUSD) * assumedINRPerUSD * (1 + taxFraction);
  return {
    photographers,
    assumptions: {
      gbPerPhotographer,
      monthlyDownloadGBPerPhotographer,
      assumedINRPerUSD,
      taxFraction,
      freeStorageGBPerManagedAccount: 10,
      modelPreviewIndexBytesIncludedInQuota: true,
    },
    annualRevenueINR: revenueINR,
    annualStorageUSD,
    annualEgressUSD,
    annualKnownSubtotalINR: knownINR,
    unquoted:
      otherAnnualUSD === null
        ? [
            "database",
            "serverless inference and matching",
            "model distribution",
            "backend request and CPU usage",
            "backup and recovery",
            "taxes and currency conversion charges",
          ]
        : [],
    annualInfrastructureTotalINR: total,
    operatingMarginPercent: total === null ? null : (100 * (revenueINR - total)) / revenueINR,
    remainingBudgetAt80PercentMarginINR: revenueINR * 0.2 - knownINR,
  };
}
if (import.meta.url === "file://" + process.argv[1]) {
  const scenarios = [1, 3, 5, 10].map((photographers) => estimateCosts({ photographers }));
  const downloadSensitivity = [300, 600, 1000].map((downloads) =>
    estimateCosts({ photographers: 1, monthlyDownloadGBPerPhotographer: downloads }),
  );
  console.log(
    JSON.stringify(
      {
        classification: "PRICE_BASED_ESTIMATE_UNVERIFIED_WORKLOAD",
        sources: PRICE_SOURCES,
        managedAccountCount: 1,
        scenario: scenarios,
        downloadSensitivity,
        r2: {
          optional: true,
          activation: false,
          december2026StandardUSDPerGBMonth: 0.015,
          newSubscriptionJanuary2027USDPerGBMonth: 0.0185,
          existingSubscriptionChangeDate: "2027-03-15",
          accountFreeGBMonth: 10,
          classAPerMillionUSD: 4.5,
          classBPerMillionUSD: 0.36,
        },
        cloudRun: {
          enabled: false,
          regionCandidate: "asia-south1",
          minimumInstances: 0,
          maximumInstancesCandidate: 1,
          actualUsage: null,
          quotedRegionRates: null,
        },
      },
      null,
      2,
    ),
  );
}
