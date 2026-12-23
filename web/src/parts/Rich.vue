<script setup lang="ts">
import { rich } from "../shop/format";
defineProps<{ text: string }>();
</script>

<template>{{ rich(text) }}</template>
