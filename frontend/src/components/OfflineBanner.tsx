import React from "react";
import { WifiOff } from "lucide-react";

interface OfflineBannerProps {
  online: boolean;
  cachedAt?: string | null;
  hasCachedData?: boolean;
  moduleName: string;
  serverActionsDisabled?: boolean;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({
  online,
  cachedAt,
  hasCachedData = false,
  moduleName,
  serverActionsDisabled = true,
}) => {
  if (online && !cachedAt) return null;

  if (!online) {
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-lg border border-[#D5A441]/40 bg-[#D5A441]/10 px-4 py-3 text-sm text-[#E7EBDD]"
      >
        <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#D5A441]" />
        <div className="space-y-0.5">
          <p className="font-medium text-[#D5A441]">
            Offline Mode — {moduleName}
          </p>
          <p className="text-xs text-[#A7B09F]">
            {hasCachedData && cachedAt
              ? `Showing cached snapshot from ${new Date(cachedAt).toLocaleString()}. Live updates${serverActionsDisabled ? " and server-dependent actions are" : " are"} paused until connectivity returns.`
              : `No cached snapshot available yet. Connect to the internet to load live ${moduleName.toLowerCase()} data.`}
          </p>
        </div>
      </div>
    );
  }

  return null;
};
