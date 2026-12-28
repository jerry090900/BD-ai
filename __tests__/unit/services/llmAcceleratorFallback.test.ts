/**
 * An accelerator the person asked for must leave a record when it did not serve the load.
 *
 * Device report (2026-12-18): with CPU running after a real "GPU unavailable" outcome, Model
 * settings → General showed no reason and no Re-test button. The persistence gate only fired on
 * `gpuAttemptFailed`, which is false for the two real refusal paths (an unsupported OpenCL GPU,
 * and an init that "succeeds" while native reports gpu:false). The record is what the UI reads,
 * so nothing was ever saved.
 *
 * The four cases, driven through the real `loadModel`:
 * a) OpenCL capability refusal → CPU + the capability reason saved;
 * b) init succeeds but native says gpu:false → CPU + reasonNoGPU saved;
 * c) NPU (HTP) fails, secondary GPU attempt serves → OPENCL + record saved, still reported on GPU;
 * d) a RAM cap zeroed the layers → nothing saved (the hardware simply cannot offload).
 */
import { initLlama, loadLlamaModelInfo } from 'llama.rn';
import { NativeModules, Platform } from 'react-native';
import RNFS from 'react-native-fs';
import DeviceInfo from 'react-native-device-info';
import { llmService } from '../../../src/services/llm';
import { hardwareService } from '../../../src/services/hardware';
import { useAppStore } from '../../../src/stores/appStore';
import { createMockLlamaContext, resetStores } from '../../utils/testHelpers';

const mockedInitLlama = initLlama as jest.MockedFunction<typeof initLlama>;
const GiB = 1024 * 1024 * 1024;
const originalPlatformOS = Object.getOwnPropertyDescriptor(Platform, 'OS');

/** Pretend the test phone runs Android (the test platform defaults to iOS). */
function runOnAndroid() {
  Object.defineProperty(Platform, 'OS', { get: () => 'android', configurable: true });
}

/** The RAM the device reports: device-info's totals and the native per-process headroom. */
function deviceRam(r: { total: number; used: number; available: number }) {
  (DeviceInfo.getTotalMemory as jest.Mock).mockResolvedValue(r.total);
  (DeviceInfo.getUsedMemory as jest.Mock).mockResolvedValue(r.used);
  NativeModules.DeviceMemoryModule = {
    getMemoryInfo: jest.fn(async () => ({ processAvailableBytes: r.available, footprintBytes: r.used })),
  };
}

describe('accelerator fallback record on load', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    resetStores();
    // 8 GB phone with 4 GB free (the test device), a Qualcomm SoC with an Adreno GPU.
    deviceRam({ total: 8 * GiB, used: 4 * GiB, available: 4 * GiB });
    (DeviceInfo.getTotalMemory as jest.Mock).mockResolvedValue(8 * GiB);
    (DeviceInfo.getUsedMemory as jest.Mock).mockResolvedValue(4 * GiB);
    (DeviceInfo.getHardware as jest.Mock).mockResolvedValue('qcom');
    delete NativeModules.LocalDreamModule;
    (RNFS.exists as jest.Mock).mockResolvedValue(true);
    (RNFS.stat as jest.Mock).mockResolvedValue({ size: 1000000, isFile: () => true } as any);
    (hardwareService as any).cachedDeviceInfo = null;
    (hardwareService as any).cachedSoCInfo = null;
    (hardwareService as any).cachedOpenCLCapability = null;
    await llmService.unloadModel();
  });

  afterEach(() => {
    if (originalPlatformOS) Object.defineProperty(Platform, 'OS', originalPlatformOS);
    (hardwareService as any).cachedDeviceInfo = null;
    (hardwareService as any).cachedSoCInfo = null;
    (hardwareService as any).cachedOpenCLCapability = null;
  });

  it('saves CPU + the capability reason when OpenCL is refused', async () => {
    runOnAndroid();
    jest.spyOn(hardwareService, 'getOpenCLCapability')
      .mockResolvedValue({ supported: false, reason: 'no_compatible_gpu' });
    const ctx = createMockLlamaContext({ gpu: false, reasonNoGPU: '', devices: [] });
    mockedInitLlama.mockResolvedValue(ctx as any);
    useAppStore.getState().updateSettings({ inferenceBackend: 'opencl', gpuLayers: 99 });

    await llmService.loadModel('/models/test.gguf');

    const { settings } = useAppStore.getState();
    expect(settings.inferenceBackend).toBe('cpu');
    expect(settings.acceleratorFallback).toEqual(expect.objectContaining({
      requestedBackend: 'opencl',
      reason: expect.stringContaining('no_compatible_gpu'),
      devices: [],
    }));
  });

  it('saves CPU + llama.rn reasonNoGPU when init succeeds on CPU despite OpenCL', async () => {
    runOnAndroid();
    jest.spyOn(hardwareService, 'getOpenCLCapability').mockResolvedValue({ supported: true });
    const ctx = createMockLlamaContext({
      gpu: false,
      reasonNoGPU: 'Adreno OpenCL returned no layers',
      devices: [],
    });
    mockedInitLlama.mockResolvedValue(ctx as any);
    useAppStore.getState().updateSettings({ inferenceBackend: 'opencl', gpuLayers: 99 });

    await llmService.loadModel('/models/test.gguf');

    const { settings } = useAppStore.getState();
    expect(settings.inferenceBackend).toBe('cpu');
    expect(settings.acceleratorFallback).toEqual(expect.objectContaining({
      requestedBackend: 'opencl',
      reason: 'Adreno OpenCL returned no layers',
    }));
    // The warning in chat still explains what happened (the context really is on CPU).
    expect(llmService.getBackendFallbackNotice()).toContain('Adreno OpenCL returned no layers');
  });

  it('keeps the GPU and still records the record when the NPU fails and the GPU fallback serves', async () => {
    runOnAndroid();
    jest.spyOn(hardwareService, 'getOpenCLCapability').mockResolvedValue({ supported: true });
    jest.spyOn(hardwareService, 'getSoCInfo')
      .mockResolvedValue({ vendor: 'qualcomm', hasNPU: true, qnnVariant: 'SM8650' } as any);
    const gpuCtx = createMockLlamaContext({ gpu: true, reasonNoGPU: '', devices: ['Adreno 730'] });
    mockedInitLlama
      .mockRejectedValueOnce(new Error('HTP init failed'))
      .mockResolvedValueOnce(gpuCtx as any);
    useAppStore.getState().updateSettings({ inferenceBackend: 'htp', gpuLayers: 99 });

    await llmService.loadModel('/models/test.gguf');

    const { settings } = useAppStore.getState();
    expect(settings.inferenceBackend).toBe('opencl');
    expect(settings.acceleratorFallback).toEqual(expect.objectContaining({
      requestedBackend: 'htp',
    }));
    // Batch 2 regression guard: the load was served on the GPU, so it must report GPU, not CPU,
    // and show no "running on CPU" notice.
    const info = llmService.getGpuInfo();
    const servedLayers = (mockedInitLlama.mock.calls[1][0] as { n_gpu_layers: number }).n_gpu_layers;
    expect(servedLayers).toBeGreaterThan(0);
    // The GPU fallback after an NPU failure asks for the OpenCL GPU only.
    expect((mockedInitLlama.mock.calls[1][0] as { devices?: string[] }).devices).toEqual(['GPUOpenCL']);
    expect(info.gpu).toBe(true);
    expect(info.gpuLayers).toBe(servedLayers);
    expect(llmService.getBackendFallbackNotice()).toBeNull();
  });

  it('does not save a record when the RAM cap zeroed the GPU layers', async () => {
    runOnAndroid();
    // A 4 GB phone: the device cap refuses any GPU offload before an attempt is made.
    deviceRam({ total: 4 * GiB, used: 2 * GiB, available: 2 * GiB });
    (DeviceInfo.getTotalMemory as jest.Mock).mockResolvedValue(4 * GiB);
    (DeviceInfo.getUsedMemory as jest.Mock).mockResolvedValue(2 * GiB);
    jest.spyOn(hardwareService, 'getOpenCLCapability').mockResolvedValue({ supported: true });
    const ctx = createMockLlamaContext({ gpu: false, reasonNoGPU: '', devices: [] });
    mockedInitLlama.mockResolvedValue(ctx as any);
    useAppStore.getState().updateSettings({
      inferenceBackend: 'opencl',
      gpuLayers: 99,
      contextLength: 1024,
    });

    await llmService.loadModel('/models/test.gguf');

    expect((mockedInitLlama.mock.calls[0][0] as { n_gpu_layers: number }).n_gpu_layers).toBe(0);
    const { settings } = useAppStore.getState();
    expect(settings.acceleratorFallback).toBeUndefined();
    expect(settings.inferenceBackend).toBe('opencl');
  });

  it('does not save a record when an accelerator backend has 0 layers requested', async () => {
    runOnAndroid();
    jest.spyOn(hardwareService, 'getOpenCLCapability').mockResolvedValue({ supported: true });
    const ctx = createMockLlamaContext({ gpu: false, reasonNoGPU: '', devices: [] });
    mockedInitLlama.mockResolvedValue(ctx as any);
    useAppStore.getState().updateSettings({
      inferenceBackend: 'opencl',
      gpuLayers: 0,
      contextLength: 1024,
    });

    await llmService.loadModel('/models/test.gguf');

    expect((mockedInitLlama.mock.calls[0][0] as { n_gpu_layers: number }).n_gpu_layers).toBe(0);
    const { settings } = useAppStore.getState();
    expect(settings.acceleratorFallback).toBeUndefined();
    expect(settings.inferenceBackend).toBe('opencl');
  });
});

describe('OpenCL ≤3B GPU policy cap (8 GB RAM safety)', () => {
  const mockHeader = (parameterCount: number) => {
    (loadLlamaModelInfo as jest.Mock).mockResolvedValue({ 'general.parameter_count': parameterCount });
  };
  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    resetStores();
    deviceRam({ total: 8 * GiB, used: 4 * GiB, available: 4 * GiB });
    (DeviceInfo.getTotalMemory as jest.Mock).mockResolvedValue(8 * GiB);
    (DeviceInfo.getUsedMemory as jest.Mock).mockResolvedValue(4 * GiB);
    (DeviceInfo.getHardware as jest.Mock).mockResolvedValue('qcom');
    delete NativeModules.LocalDreamModule;
    (RNFS.exists as jest.Mock).mockResolvedValue(true);
    (RNFS.stat as jest.Mock).mockResolvedValue({ size: 1000000, isFile: () => true } as any);
    (hardwareService as any).cachedDeviceInfo = null;
    (hardwareService as any).cachedSoCInfo = null;
    (hardwareService as any).cachedOpenCLCapability = null;
  });
  afterEach(() => {
    if (originalPlatformOS) Object.defineProperty(Platform, 'OS', originalPlatformOS);
    (hardwareService as any).cachedDeviceInfo = null;
    (hardwareService as any).cachedSoCInfo = null;
    (hardwareService as any).cachedOpenCLCapability = null;
  });

  it('keeps Adreno GPU layers for a ≤3B model and asks for GPUOpenCL only (never HTP0)', async () => {
    runOnAndroid();
    mockHeader(1_500_000_000);
    jest.spyOn(hardwareService, 'getOpenCLCapability').mockResolvedValue({ supported: true });
    mockedInitLlama.mockResolvedValue(
      createMockLlamaContext({ gpu: true, reasonNoGPU: '', devices: ['Adreno 730'] }) as any,
    );
    useAppStore.getState().updateSettings({ inferenceBackend: 'opencl', gpuLayers: 99 });

    await llmService.loadModel('/models/small.gguf');

    expect((mockedInitLlama.mock.calls[0][0] as any).n_gpu_layers).toBeGreaterThan(0);
    expect(useAppStore.getState().settings.inferenceBackend).toBe('opencl');
    // GPU mode passes the OpenCL GPU ONLY: no HTP0 beside it (HTP0 + OpenCL corrupted logits).
    const devices = (mockedInitLlama.mock.calls[0][0] as any).devices;
    expect(devices).toEqual(['GPUOpenCL']);
    expect(devices).not.toContain('HTP0');
  });

  it('caps a >3B model to CPU silently, with no accelerator fallback record', async () => {
    runOnAndroid();
    mockHeader(7_000_000_000);
    jest.spyOn(hardwareService, 'getOpenCLCapability').mockResolvedValue({ supported: true });
    mockedInitLlama.mockResolvedValue(
      createMockLlamaContext({ gpu: false, reasonNoGPU: '', devices: [] }) as any,
    );
    useAppStore.getState().updateSettings({ inferenceBackend: 'opencl', gpuLayers: 99 });

    await llmService.loadModel('/models/large.gguf');

    expect((mockedInitLlama.mock.calls[0][0] as any).n_gpu_layers).toBe(0);
    const { settings } = useAppStore.getState();
    expect(settings.inferenceBackend).toBe('opencl');
    expect(settings.acceleratorFallback).toBeUndefined();
    expect(llmService.getBackendFallbackNotice()).toBeNull();
    // The load did not serve OpenCL, so the kv_unified/session flag does not stay on.
    expect((llmService as any).loadedKvUnified).toBe(false);
  });
});

describe('HTP0 blocked on SM7635 (Snapdragon 7s Gen 4)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    resetStores();
    deviceRam({ total: 8 * GiB, used: 4 * GiB, available: 4 * GiB });
    (DeviceInfo.getTotalMemory as jest.Mock).mockResolvedValue(8 * GiB);
    (DeviceInfo.getUsedMemory as jest.Mock).mockResolvedValue(4 * GiB);
    (DeviceInfo.getHardware as jest.Mock).mockResolvedValue('qcom');
    delete NativeModules.LocalDreamModule;
    (RNFS.exists as jest.Mock).mockResolvedValue(true);
    (RNFS.stat as jest.Mock).mockResolvedValue({ size: 1000000, isFile: () => true } as any);
    (hardwareService as any).cachedDeviceInfo = null;
    (hardwareService as any).cachedSoCInfo = null;
    (hardwareService as any).cachedOpenCLCapability = null;
    await llmService.unloadModel();
  });
  afterEach(() => {
    if (originalPlatformOS) Object.defineProperty(Platform, 'OS', originalPlatformOS);
    (hardwareService as any).cachedDeviceInfo = null;
    (hardwareService as any).cachedSoCInfo = null;
    (hardwareService as any).cachedOpenCLCapability = null;
  });

  it('loads on CPU with HTP0 devices withheld and saves no fallback record', async () => {
    runOnAndroid();
    jest.spyOn(hardwareService, 'getSoCInfo').mockResolvedValue({
      vendor: 'qualcomm',
      hasNPU: true,
      qnnVariant: 'min',
      htpBlocked: true,
    } as any);
    mockedInitLlama.mockResolvedValue(
      createMockLlamaContext({ gpu: false, reasonNoGPU: '', devices: [] }) as any,
    );
    useAppStore.getState().updateSettings({ inferenceBackend: 'htp', gpuLayers: 99 });

    await llmService.loadModel('/models/test.gguf');

    const params = mockedInitLlama.mock.calls[0][0] as {
      n_gpu_layers: number;
      devices?: string[];
    };
    expect(params.n_gpu_layers).toBe(0);
    expect(params.devices ?? []).not.toContain('HTP0');
    const { settings } = useAppStore.getState();
    // The person's choice is left as picked; no accelerator failure record or chat notice.
    expect(settings.inferenceBackend).toBe('htp');
    expect(settings.acceleratorFallback).toBeUndefined();
    expect(llmService.getBackendFallbackNotice()).toBeNull();
  });

  it('still routes to HTP0 on an 8-series flagship', async () => {
    runOnAndroid();
    jest.spyOn(hardwareService, 'getSoCInfo').mockResolvedValue({
      vendor: 'qualcomm',
      hasNPU: true,
      qnnVariant: '8gen2',
    } as any);
    jest.spyOn(hardwareService, 'getOpenCLCapability').mockResolvedValue({ supported: true });
    mockedInitLlama.mockResolvedValue(
      createMockLlamaContext({ gpu: true, reasonNoGPU: '', devices: ['HTP0'] }) as any,
    );
    useAppStore.getState().updateSettings({ inferenceBackend: 'htp', gpuLayers: 99 });

    await llmService.loadModel('/models/test.gguf');

    const params = mockedInitLlama.mock.calls[0][0] as { n_gpu_layers: number; devices?: string[] };
    expect(params.devices).toEqual(['HTP0', 'CPU']);
    expect(params.n_gpu_layers).toBeGreaterThan(0);
  });
});
