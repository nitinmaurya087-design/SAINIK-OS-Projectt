import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Unexpected rendering error",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0B1220] p-6 text-[#F5F2EB]">
          <div className="max-w-md rounded-2xl border border-[#EF4444]/40 bg-[#172235] p-6 text-center shadow-2xl">
            <h1 className="text-lg font-semibold text-[#EF4444]">
              SAINIK OS UI Recovery
            </h1>
            <p className="mt-2 text-sm text-[#94A3B8]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-[#C8A96B] px-4 py-2 text-sm font-semibold text-[#0B1220] hover:bg-[#D6BA82]"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
