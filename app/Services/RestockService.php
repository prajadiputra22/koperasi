<?php

namespace App\Services;

use App\Models\Prediction;
use Illuminate\Support\Facades\DB;

class RestockService
{
    public function checkAndCompleteRestocks(): void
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