interface StepProgressProps {
  currentStep: number;
  totalSteps: number;
  stepTitle?: string;
}

export function StepProgress({ currentStep, totalSteps, stepTitle }: StepProgressProps) {
  const percentage = Math.min(100, Math.max(0, Math.round((currentStep / totalSteps) * 100)));

  return (
    <div className="w-full space-y-2">
      <div className="flex items-center justify-between text-xs font-medium">
        <span className="text-[#525266] dark:text-[#B4B4C7] tabular-nums">
          Step {currentStep} of {totalSteps}
        </span>
        {stepTitle && (
          <span className="font-semibold text-[#111118] dark:text-[#F5F5FA] truncate max-w-[60%]">
            {stepTitle}
          </span>
        )}
      </div>

      <div
        role="progressbar"
        aria-valuenow={currentStep}
        aria-valuemin={1}
        aria-valuemax={totalSteps}
        aria-label={`Sign-up progress: step ${currentStep} of ${totalSteps}`}
        className="h-2 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10"
      >
        <div
          className="h-full rounded-full bg-brand-gradient transition-all duration-300 ease-out"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
