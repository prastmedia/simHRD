import React, { useState } from 'react';
import { useApp } from './AppContext';
import {
  Lock,
  User,
  LogIn,
  Eye,
  EyeOff,
  Building2,
  Moon,
  Sun,
  Fingerprint,
  Clock,
  Calculator,
  Award,
  AlertCircle
} from 'lucide-react';
import textileHrdImg from '../assets/images/textile_hrd_weaving_1789476054405.jpg';

export default function LoginView() {
  const { login, companyProfile, darkMode, toggleDarkMode } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError('Username dan password wajib diisi.');
      return;
    }

    setLoading(true);
    setError('');

    const success = await login(username, password);
    setLoading(false);
    if (!success) {
      setError('Username atau password salah, atau layanan server HRD belum tersedia. Silakan periksa kembali kredensial Anda.');
    } else {
      setPassword('');
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-slate-50 dark:bg-slate-950 font-sans transition-colors duration-300">
      
      {/* ========================================================================= */}
      {/* LEFT PANEL: AUTHENTICATION & LOGIN FORM (MOBILE, TABLET, DESKTOP)        */}
      {/* ========================================================================= */}
      <div className="w-full lg:w-[460px] xl:w-[520px] shrink-0 bg-white dark:bg-slate-900 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between p-6 sm:p-10 lg:p-12 z-10 relative">
        
        {/* Top Bar: Theme Toggle */}
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={toggleDarkMode}
            className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center justify-center cursor-pointer shrink-0"
            title={darkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          >
            {darkMode ? <Sun className="w-4.5 h-4.5 text-amber-400" /> : <Moon className="w-4.5 h-4.5 text-slate-600" />}
          </button>
        </div>

        {/* Center Section: Centered Company Identity + Login Form */}
        <div className="my-8 lg:my-auto w-full max-w-md mx-auto space-y-7">
          
          {/* Large Centered Logo & Company Name */}
          <div className="flex flex-col items-center text-center space-y-3.5 pb-6 border-b border-slate-200 dark:border-slate-800">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-brand-600 flex items-center justify-center text-white shadow-lg shadow-brand-600/20 shrink-0 p-3">
              {companyProfile.logoUrl ? (
                <img
                  src={companyProfile.logoUrl}
                  alt={companyProfile.namaPerusahaan}
                  className="w-full h-full object-contain rounded-xl"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <Building2 className="w-10 h-10 sm:w-12 sm:h-12" />
              )}
            </div>
            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-snug">
                {companyProfile.namaPerusahaan}
              </h1>
              {companyProfile.slogan && (
                <p className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
                  {companyProfile.slogan}
                </p>
              )}
            </div>
          </div>

          {/* Centered Form Heading & Description */}
          <div className="space-y-3 text-center">
            <p className="text-sm sm:text-base font-bold text-brand-600 dark:text-brand-400 tracking-wide uppercase">
              Portal Autentikasi Sistem HRD
            </p>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
              Selamat Datang Kembali
            </h2>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
              Masukkan kredensial akun Anda untuk mengakses dashboard manajemen kepegawaian, presensi harian, dan penggajian.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm font-medium flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span className="flex-1">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Username Field */}
            <div className="space-y-2">
              <label
                htmlFor="login-username"
                className="text-sm font-semibold text-slate-700 dark:text-slate-300 block"
              >
                Username Akun
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                  <User className="w-4.5 h-4.5" />
                </span>
                <input
                  id="login-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username Anda"
                  className="w-full pl-11 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 font-medium transition-all"
                  disabled={loading}
                  autoComplete="username"
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-2">
              <label
                htmlFor="login-password"
                className="text-sm font-semibold text-slate-700 dark:text-slate-300 block"
              >
                Password
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                  <Lock className="w-4.5 h-4.5" />
                </span>
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password Anda"
                  className="w-full pl-11 pr-11 py-3 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 font-medium transition-all"
                  disabled={loading}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer transition-colors"
                  disabled={loading}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                >
                  {showPassword ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-5 rounded-xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 disabled:bg-slate-400 text-white font-semibold text-sm tracking-wide shadow-sm hover:shadow transition-all disabled:cursor-not-allowed flex items-center justify-center gap-2.5 cursor-pointer"
            >
              {loading ? (
                <>
                  <div className="w-4.5 h-4.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Memverifikasi Akses...</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4.5 h-4.5" />
                  <span>Masuk ke Aplikasi</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Bottom Footer: Copyright & Developer */}
        <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Sistem HRD Terintegrasi © 2026</span>
          <span>
            Dikembangkan oleh <strong className="text-slate-800 dark:text-slate-200 font-semibold">Alvirza Mobile Tech</strong>
          </span>
        </div>

      </div>

      {/* ========================================================================= */}
      {/* RIGHT PANEL: APPLICATION DESCRIPTION & SHOWCASE (DESKTOP, TABLET, MOBILE) */}
      {/* ========================================================================= */}
      <div className="flex-1 bg-slate-900 dark:bg-slate-950 text-white p-6 sm:p-10 lg:p-12 xl:p-16 flex flex-col justify-between relative overflow-hidden">
        
        {/* Subtle Background Gradient Accent */}
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-brand-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-4xl mx-auto w-full my-auto space-y-8">
          
          {/* Top Application Description Header */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-sky-400">
              <span>Sistem Informasi Sumber Daya Manusia</span>
              <span aria-hidden="true">·</span>
              <span>Manufaktur Tekstil &amp; Pertenunan</span>
              <span aria-hidden="true">·</span>
              <span>Terintegrasi Cloud</span>
            </div>

            <h2 className="text-2xl sm:text-3xl xl:text-4xl font-bold text-white tracking-tight leading-tight">
              Otomasi Manajemen Tenaga Kerja, Presensi Biometrik &amp; Penggajian Terpadu
            </h2>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
              Platform manajemen HRD yang dirancang khusus untuk operasional industri tekstil dan manufaktur. Mengelola siklus administrasi karyawan mulai dari pencatatan kehadiran biometrik, jadwal operasional tiga shift, perhitungan lembur, hingga rekapitulasi slip gaji bulanan secara akurat.
            </p>
          </div>

          {/* Visual Hero Showcase Banner */}
          <div className="relative rounded-2xl overflow-hidden border border-slate-800 shadow-xl bg-slate-950">
            <img
              src={textileHrdImg}
              alt="Ilustrasi Operasional HRD Manufaktur Tekstil"
              className="w-full h-48 sm:h-60 lg:h-56 xl:h-64 object-cover object-center"
              referrerPolicy="no-referrer"
            />
            <div className=" inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent absolute" />
            <div className="absolute bottom-4 left-5 right-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-white">
                  Ekosistem Operasional Pabrik 24 Jam
                </p>
                <p className="text-xs text-slate-300">
                  Mendukung Shift 1, Shift 2, Shift 3, Dayshift, serta Import Rekap Absensi Excel Otomatis
                </p>
              </div>
              <span className="text-xs font-mono text-sky-300">
                Cutoff &amp; Tutup Buku Otomatis
              </span>
            </div>
          </div>

          {/* 4 Core Module Descriptions (Responsive Grid: 1 col mobile, 2 cols tablet/desktop) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            
            {/* Feature 1 */}
            <div className="p-5 rounded-xl bg-slate-800/60 border border-slate-800 space-y-2">
              <div className="flex items-center gap-2.5 text-sky-400 font-semibold text-sm">
                <Fingerprint className="w-5 h-5 shrink-0" />
                <h3>01. Presensi Biometrik &amp; Rekap Excel</h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Pencatatan kehadiran menggunakan verifikasi wajah dan sidik jari multi-sampel, dilengkapi fitur import rekap absensi Excel yang men-generate log kehadiran harian secara otomatis.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="p-5 rounded-xl bg-slate-800/60 border border-slate-800 space-y-2">
              <div className="flex items-center gap-2.5 text-emerald-400 font-semibold text-sm">
                <Clock className="w-5 h-5 shrink-0" />
                <h3>02. Manajemen Shift, Cuti &amp; Lembur</h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Pengaturan jadwal kerja multi-shift 24 jam, lembur istirahat, serta sinkronisasi otomatis permohonan cuti dan izin resmi (lelayu, keluarga, surat dokter) ke log harian.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="p-5 rounded-xl bg-slate-800/60 border border-slate-800 space-y-2">
              <div className="flex items-center gap-2.5 text-amber-400 font-semibold text-sm">
                <Calculator className="w-5 h-5 shrink-0" />
                <h3>03. Kalkulasi Payroll, Koperasi &amp; BPJS</h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Perhitungan otomatis gaji pokok, insentif kehadiran, tunjangan prestasi, potongan BPJS Ketenagakerjaan &amp; Kesehatan, serta potongan koperasi non-permanen per periode.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="p-5 rounded-xl bg-slate-800/60 border border-slate-800 space-y-2">
              <div className="flex items-center gap-2.5 text-purple-400 font-semibold text-sm">
                <Award className="w-5 h-5 shrink-0" />
                <h3>04. Karir, Mutasi &amp; Evaluasi Disiplin</h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Pemantauan masa kontrak kerja karyawan, pengangkatan karyawan tetap, mutasi antar divisi/grup, pencatatan penghargaan prestasi, serta administrasi Surat Peringatan (SP).
              </p>
            </div>

          </div>

        </div>

        {/* Bottom Info Bar */}
        {(companyProfile.alamat || companyProfile.telepon || companyProfile.email) && (
          <div className="relative z-10 max-w-4xl mx-auto w-full pt-8 mt-8 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
            <span>{companyProfile.alamat}</span>
            <span className="font-mono text-slate-300">
              {[companyProfile.telepon, companyProfile.email].filter(Boolean).join(' · ')}
            </span>
          </div>
        )}

      </div>

    </div>
  );
}
