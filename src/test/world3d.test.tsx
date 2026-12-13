import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/context/ToastContext';
import { StoreProvider } from '@/context/StoreContext';
import { AuthProvider } from '@/context/AuthContext';
import { CartProvider } from '@/context/CartContext';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminLoginPage } from '@/pages/admin/AdminLoginPage';
import { AdminHeroStudioPage } from '@/pages/admin/AdminHeroStudioPage';
import { AdminWorldManagerPage } from '@/pages/admin/AdminWorldManagerPage';
import {
  BOUTIQUE_WAYPOINTS,
  clampProgress,
  getActiveZoneForProgress,
  getLightingAtmosphere,
  sampleWorldCamera,
} from '@/components/three/world/worldConfig';
import { validateUploadFile } from '@/lib/format';
import { startAiHeroGeneration } from '@/services/hero3dService';

function renderWithProviders(ui: React.ReactNode, initialEntries: string[]) {
  return render(
    <MemoryRouter
      initialEntries={initialEntries}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <ToastProvider>
        <StoreProvider>
          <AuthProvider>
            <CartProvider>{ui}</CartProvider>
          </AuthProvider>
        </StoreProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('Connected 3D World Navigation, Upload Validation, and AI Studio Guards', () => {
  it('progresses continuously forward along the connected architectural camera path', () => {
    const entrance = sampleWorldCamera(0);
    const showroom = sampleWorldCamera(0.34);
    const collections = sampleWorldCamera(0.68);
    const editorial = sampleWorldCamera(1);

    // Camera physically walks deeper along -Z from Entrance (+4.35) through Showroom to Editorial (-32.4)
    expect(entrance.position.z).toBeGreaterThan(0);
    expect(showroom.position.z).toBeLessThan(entrance.position.z);
    expect(collections.position.z).toBeLessThan(showroom.position.z);
    expect(editorial.position.z).toBeLessThan(collections.position.z);

    // Clamps out-of-range scroll progress cleanly
    expect(clampProgress(-0.5)).toBe(0);
    expect(clampProgress(1.8)).toBe(1);
    expect(clampProgress(Number.NaN)).toBe(0);
  });

  it('maps scroll progress accurately to all 5 connected boutique spaces', () => {
    expect(BOUTIQUE_WAYPOINTS).toHaveLength(5);
    expect(getActiveZoneForProgress(0.0).id).toBe('entrance');
    expect(getActiveZoneForProgress(0.26).id).toBe('showroom');
    expect(getActiveZoneForProgress(0.52).id).toBe('new_arrivals');
    expect(getActiveZoneForProgress(0.76).id).toBe('collections');
    expect(getActiveZoneForProgress(1.0).id).toBe('editorial');
  });

  it('resolves lighting atmosphere presets cleanly with safe default fallback', () => {
    expect(getLightingAtmosphere('evening_runway').isDarkTheme).toBe(true);
    expect(getLightingAtmosphere('golden_hour').id).toBe('golden_hour');
    expect(getLightingAtmosphere('unknown_preset').id).toBe('parisian_daylight');
    expect(getLightingAtmosphere(null).id).toBe('parisian_daylight');
  });

  it('validates GLB/GLTF 3D model uploads up to 50 MB and rejects unsupported file types', () => {
    const validGlb = new File([new Uint8Array(1024)], 'hero-look.glb', {
      type: 'model/gltf-binary',
    });
    expect(validateUploadFile(validGlb, true)).toBeNull();
    expect(validateUploadFile(validGlb, false)).toMatch(/Unsupported file type/i);

    const invalidExe = new File([new Uint8Array(512)], 'script.exe', {
      type: 'application/x-msdownload',
    });
    expect(validateUploadFile(invalidExe, true)).toMatch(/Unsupported file type/i);
  });

  it('never fakes AI Image-to-3D generation when backend is unconfigured', async () => {
    await expect(
      startAiHeroGeneration({
        provider: 'tripo',
        title: 'Test Campaign Look',
        prompt_notes: '',
        source_image_url: 'https://example.com/look.png',
      })
    ).rejects.toThrow(/Supabase is not configured/i);
  });

  it('protects /admin/hero-studio and /admin/world behind AdminGuard', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route
          path="/admin/hero-studio"
          element={
            <AdminGuard>
              <AdminHeroStudioPage />
            </AdminGuard>
          }
        />
        <Route
          path="/admin/world"
          element={
            <AdminGuard>
              <AdminWorldManagerPage />
            </AdminGuard>
          }
        />
      </Routes>,
      ['/admin/hero-studio']
    );

    expect(await screen.findByText('Administrator Sign In')).toBeInTheDocument();
    expect(screen.queryByText('3D Hero Studio')).not.toBeInTheDocument();
  });
});
