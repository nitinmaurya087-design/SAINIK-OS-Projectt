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
        <div className="flex min-h-screen items-center justify-center bg-[#101713] p-6 text-[#E7EBDD]">
          <div className="max-w-md rounded-lg border border-[#C65B50]/40 bg-[#202C24] p-6 text-center shadow-2xl">
            <h1 className="text-lg font-semibold text-[#C65B50]">
              SAINIK OS UI Recovery
            </h1>
            <p className="mt-2 text-sm text-[#A7B09F]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-[#79845A] px-4 py-2 text-sm font-semibold text-[#101713] hover:bg-[#D6BA82]"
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
