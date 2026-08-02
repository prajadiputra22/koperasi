<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class UserSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        User::create(['username' => 'koperasi', 'email' => 'koperasi@example.com', 'password' => 'bismillah123', 'role' => 'admin']);
        User::create(['username' => 'kaka', 'email' => 'kaka@example.com', 'password' => 'kaka123', 'role' => 'admin']);
    }
}
