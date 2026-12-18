import { Construction } from 'lucide-react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { GradientButton } from '../components/GradientButton';
import { Logo } from '../components/Logo';
import { MobileShell } from '../components/MobileShell';

interface ComingSoonPageProps {
  title: string;
  subtitle: string;
}

export function ComingSoonPage({ title, subtitle }: ComingSoonPageProps) {
  const navigate = useNavigate();

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col px-6 pt-5 pb-6">
        <header className="flex items-center justify-between">
          <Logo size="sm" />
        </header>

        <motion.main
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="my-auto flex flex-col items-center text-center space-y-5 py-10"
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow">
            <Construction size={28} />
          </div>

          <div className="space-y-2 max-w-xs">
            <h1 className="font-display text-2xl font-bold tracking-tight">
              {title} — Coming soon 🚧
            </h1>
            <p className="text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
              {subtitle}
            </p>
          </div>

          <GradientButton variant="secondary" fullWidth={false} onClick={() => navigate('/home')}>
            Back to Home
          </GradientButton>
        </motion.main>
      </div>

      <BottomNav />
    </MobileShell>
  );
}
