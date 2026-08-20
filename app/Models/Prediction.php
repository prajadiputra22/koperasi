<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Prediction extends Model
{
    protected $fillable = [
        'product_id',
        'rekomendasi_stok',
        'rop',
        'tanggal_prediksi',
        'mape',
        'lead_time',
        'restock_status',
        'jumlah_restock',
        'tanggal_mulai_restock',
        'tanggal_selesai_restock',
    ];

    protected $casts = [
        'tanggal_prediksi'        => 'date',
        'mape'                    => 'float',
        'tanggal_mulai_restock'   => 'date',
        'tanggal_selesai_restock' => 'date',
    ];

    public function product()
    {
        return $this->belongsTo(Product::class);
    }
}