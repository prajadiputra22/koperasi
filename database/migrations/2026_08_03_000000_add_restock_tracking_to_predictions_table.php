<?php
// database/migrations/2026_08_03_000000_add_restock_tracking_to_predictions_table.php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('predictions', function (Blueprint $table) {
            $table->integer('lead_time')->nullable()->after('mape');
            $table->enum('restock_status', ['none', 'proses', 'selesai'])->default('none')->after('lead_time');
            $table->integer('jumlah_restock')->nullable()->after('restock_status');
            $table->date('tanggal_mulai_restock')->nullable()->after('jumlah_restock');
            $table->date('tanggal_selesai_restock')->nullable()->after('tanggal_mulai_restock');
        });
    }

    public function down(): void
    {
        Schema::table('predictions', function (Blueprint $table) {
            $table->dropColumn([
                'lead_time', 'restock_status', 'jumlah_restock',
                'tanggal_mulai_restock', 'tanggal_selesai_restock',
            ]);
        });
    }
};