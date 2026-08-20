<?php

namespace App\Http\Controllers;

use App\Models\Transaction;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Barryvdh\DomPDF\Facade\Pdf;

class OrderController extends Controller
{
    public function index()
    {
        return view('order');
    }

    // Web: tampilkan halaman detail (blade view
    public function show($order_id)
    {
        return view('detail_transaction', ['order_id' => $order_id]);
    }

    // API: kembalikan JSON detail transaks
    public function getOrderDetail($order_id)
    {
        $transactions = Transaction::with('product')
            ->where('num_factur', $order_id)
            ->get();

        if ($transactions->isEmpty()) {
            return response()->json(['success' => false, 'message' => 'Order not found'], 404);
        }

        return response()->json([
            'success'      => true,
            'num_factur'   => $order_id,
            'transactions' => $transactions,
        ]);
    }

    // API: return transactions grouped by num_factur
    public function getOrders(Request $request)
    {
        $status = $request->input('status', 'all');

        $query = Transaction::with('product')
            ->orderByDesc('created_at');

        if ($status !== 'all') {
            $map = [
                'process'   => 'pending',
                'completed' => 'completed',
            ];
            if (isset($map[$status])) {
                $query->where('payment_status', $map[$status]);
            }
        }

        $rows = $query->get();

        $grouped = $rows->groupBy('num_factur')->map(function ($items) {
            $first = $items->first();

            return [
                'num_factur'     => $first->num_factur,
                'name_customer'  => $first->name_customer,
                'no_telephone'   => $first->no_telephone,
                'address'        => $first->address,
                'recipient'      => $first->recipient,
                'payment_method' => $first->payment_method,
                'payment_status' => $first->payment_status,
                'notes'          => $first->notes,
                'total_amount'   => $items->sum('total_amount'),
                'total_items'    => $items->count(),
                'date'           => $first->created_at->format('d M Y'),
                'created_at'     => $first->created_at->toISOString(),
            ];
        })->values();

        return response()->json([
            'success' => true,
            'orders'  => $grouped,
            'total'   => $grouped->count(),
        ]);
    }

    public function updateStatus(Request $request, $order_id)
    {
        $request->validate(['status' => 'required|string|in:pending,processing,completed,cancelled']);

        $transactions = Transaction::with('product')
            ->where('num_factur', $order_id)
            ->get();

        if ($transactions->isEmpty()) {
            return response()->json(['success' => false, 'message' => 'Order not found'], 404);
        }

        $current = $transactions->first()->payment_status;

        // Validasi transisi status
        if ($current === 'completed') {
            return response()->json(['success' => false, 'message' => 'Pesanan yang sudah selesai tidak dapat diubah'], 422);
        }
        if ($current === 'cancelled') {
            return response()->json(['success' => false, 'message' => 'Pesanan sudah dibatalkan'], 422);
        }

        DB::transaction(function () use ($transactions, $order_id, $request) {
            if ($request->status === 'cancelled') {
                foreach ($transactions as $trx) {
                    if ($trx->id_products && $trx->total_item) {
                        Product::where('id', $trx->id_products)
                            ->increment('stock', (int) $trx->total_item);
                    }
                }
            }

            Transaction::where('num_factur', $order_id)
                ->update(['payment_status' => $request->status]);
        });

        return response()->json([
            'success'    => true,
            'message'    => $request->status === 'cancelled'
                ? 'Pesanan dibatalkan dan stok telah dikembalikan'
                : 'Status pesanan diperbarui',
            'num_factur' => $order_id,
            'new_status' => $request->status,
        ]);
    }

    // Web: cetak faktur
    public function printInvoice($order_id)
    {
        $items = Transaction::with('product.unit')
            ->where('num_factur', $order_id)
            ->get();

        if ($items->isEmpty()) {
            abort(404, 'Faktur tidak ditemukan');
        }

        $order = $items->first();

        $totalAmount = $items->sum('total_amount');
        $saldo       = 0; 
        $pdf = Pdf::loadView('invoice', [
            'order'         => $order,
            'items'         => $items,
            'invoiceNumber' => $order->num_factur,
            'invoiceDate'   => $order->created_at->format('d-m-Y'),
            'totalAmount'   => $totalAmount,
            'saldo'         => $saldo,
        ])->setPaper('a4', 'portrait');

        return $pdf->stream('Faktur-' . $order->num_factur . '.pdf');
    }
}