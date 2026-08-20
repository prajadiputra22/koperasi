<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\Prediction;
use App\Services\PredictionStockService;
use App\Services\RestockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Exception;

class PredictionController extends Controller
{
    public function __construct(
        protected PredictionStockService $predictionService,
        protected RestockService $restockService,
    ) {}

    public function index()
    {
        $this->restockService->checkAndCompleteRestocks();

        $products = Product::where('is_active', true)
            ->orderBy('name_product', 'asc')
            ->get();

        $predictions = Prediction::with('product')
            ->whereHas('product', fn($q) => $q->where('is_active', true))
            ->get()
            ->keyBy('product_id');

        $historyRows = $products->map(function ($product) use ($predictions) {
            $pred = $predictions->get($product->id);

            return [
                'product_id'              => $product->id,
                'product_name'             => $product->name_product,
                'stock'                    => (int) ($product->stock ?? 0),
                'safety_stock'             => $pred ? (int) $pred->rekomendasi_stok : null,
                'rop'                      => $pred ? (int) $pred->rop : null,
                'tanggal'                  => $pred ? $pred->tanggal_prediksi : null,
                'mape'                     => $pred ? $pred->mape : null,
                'lead_time'                => $pred ? $pred->lead_time : null,
                'restock_status'           => $pred ? $pred->restock_status : 'none',
                'tanggal_selesai_restock'  => $pred ? $pred->tanggal_selesai_restock : null,
            ];
        });

        return view('prediction', compact('products', 'historyRows'));
    }

    public function predict(Request $request)
    {
        $request->validate([
            'product_id' => 'required|exists:products,id',
            'lead_time'  => 'required|integer|min:1|max:90',
        ]);

        $product   = Product::findOrFail($request->product_id);
        $produkKey = strtolower(str_replace(' ', '_', $product->name_product));

        $modelsPath = base_path('ml/models');
        $modelKeras = $modelsPath . '/lstm_' . $produkKey . '_model.keras';
        $modelH5    = $modelsPath . '/lstm_' . $produkKey . '_model.h5';
        $scaler     = $modelsPath . '/scaler_' . $produkKey . '.pkl';
        $lastSeq    = $modelsPath . '/last_seq_' . $produkKey . '.npy';

        $pesanError = "Data transaksi untuk \"{$product->name_product}\" belum mencukupi (minimal 30 hari).";

        if ((!file_exists($modelKeras) && !file_exists($modelH5)) ||
            !file_exists($scaler) ||
            !file_exists($lastSeq)) {
            return response()->json([
                'success' => false,
                'message' => $pesanError,
            ], 422);
        }

        $currentStock = (int) ($product->stock ?? 0);

        $history = DB::table('transactions')
            ->where('id_products', $product->id)
            ->whereNotNull('total_item')
            ->orderBy('created_at', 'desc')
            ->limit(60)
            ->pluck('total_item')
            ->reverse()
            ->values()
            ->map(fn($v) => (float) $v)
            ->toArray();

        $historyInput = count($history) >= 30 ? $history : [];

        try {
            $hasil = $this->predictionService->prediksi(
                produk      : $produkKey,
                history     : $historyInput,
                leadTime    : (int) $request->lead_time,
                forecastDays: 30,
            );

            $mape = isset($hasil['mape']) ? round((float) $hasil['mape'], 2) : null;

            // Prediksi baru => reset siklus restock sebelumnya
            Prediction::updateOrCreate(
                ['product_id' => $product->id],
                [
                    'rekomendasi_stok'        => round($hasil['recommended_order']),
                    'rop'                     => round($hasil['rop']),
                    'tanggal_prediksi'        => today(),
                    'mape'                    => $mape,
                    'lead_time'               => (int) $request->lead_time,
                    'restock_status'          => 'none',
                    'jumlah_restock'          => null,
                    'tanggal_mulai_restock'   => null,
                    'tanggal_selesai_restock' => null,
                ]
            );

            return response()->json([
                'success' => true,
                'data'    => [
                    'product_id'       => $product->id,
                    'product_name'     => $product->name_product,
                    'rekomendasi_stok' => round($hasil['recommended_order']),
                    'rop'              => round($hasil['rop']),
                    'current_stock'    => $currentStock,
                    'tanggal'          => today()->translatedFormat('d F Y'),
                    'tanggal_raw'      => today()->toDateString(),
                    'mape'             => $mape,
                    'lead_time'        => (int) $request->lead_time,
                ],
            ]);

        } catch (Exception $e) {
            Log::error('[Prediction] ' . $e->getMessage());

            return response()->json([
                'success' => false,
                'message' => $pesanError,
            ], 500);
        }
    }

    public function startRestock(Request $request)
    {
        $request->validate([
            'product_id' => 'required|exists:products,id',
        ]);

        $prediction = Prediction::where('product_id', $request->product_id)->first();

        if (!$prediction) {
            return response()->json([
                'success' => false,
                'message' => 'Belum ada data prediksi untuk produk ini.',
            ], 422);
        }

        if ($prediction->restock_status === 'proses') {
            return response()->json([
                'success' => false,
                'message' => 'Restock untuk produk ini sedang berjalan.',
            ], 422);
        }

        $product       = $prediction->product;
        $currentStock  = (int) ($product->stock ?? 0);
        $jumlahRestock = max(0, (int) $prediction->rekomendasi_stok - $currentStock);
        $leadTime      = $prediction->lead_time ?? 7;

        $prediction->update([
            'restock_status'          => 'proses',
            'jumlah_restock'          => $jumlahRestock,
            'tanggal_mulai_restock'   => today(),
            'tanggal_selesai_restock' => null,
        ]);

        return response()->json([
            'success' => true,
            'data' => [
                'product_id'       => $product->id,
                'restock_status'   => 'proses',
                'jumlah_restock'   => $jumlahRestock,
                'estimasi_selesai' => today()->copy()->addDays($leadTime)->translatedFormat('d F Y'),
            ],
        ]);
    }

    private function checkAndCompleteRestocks(): void
    {
        $processing = Prediction::where('restock_status', 'proses')->get();

        foreach ($processing as $pred) {
            $leadTime   = $pred->lead_time ?? 7;
            $targetDate = $pred->tanggal_mulai_restock->copy()->addDays($leadTime);

            if (today()->greaterThanOrEqualTo($targetDate)) {
                DB::transaction(function () use ($pred) {
                    $product = $pred->product;
                    $product->increment('stock', $pred->jumlah_restock ?? 0);

                    $pred->update([
                        'restock_status'          => 'selesai',
                        'tanggal_selesai_restock' => today(),
                    ]);
                });
            }
        }
    }
}