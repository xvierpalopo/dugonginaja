"""
Stores the GRU weights of ipa_to_indo.onnx as INT8 (run after quantize_dynamic, which skips GRU).

Each weight tensor becomes INT8 + one scale per hidden unit + DequantizeLinear. ONNX Runtime folds that back to
FP32 when the session is created, so the GRU kernel, speed and accuracy stay the same; only the download shrinks.
Keep the scales on a plain tensor axis: a Reshape after DequantizeLinear hits onnxruntime issue #28491.

Usage:
  ml-training/.venv/bin/python ml-training/quantize_gru_weights.py IN.onnx OUT.onnx

Promote OUT.onnx only if ml-training/eval_wave4b2.mjs shows held-out accuracy >= the current model.
"""

import os
import sys

import numpy as np
import onnx
from onnx import helper, numpy_helper

HIDDEN_AXIS = 1  # GRU W/R are [num_directions, 3 * hidden, input_or_hidden]


def main(src: str, dst: str) -> None:
    model = onnx.load(src)
    graph = model.graph
    weight_names = {name for node in graph.node if node.op_type == "GRU" for name in node.input[1:3]}
    dequant_nodes = []
    for init in [i for i in graph.initializer if i.name in weight_names]:
        weight = numpy_helper.to_array(init)
        if weight.dtype != np.float32:
            continue
        scale = (np.abs(weight).max(axis=(0, 2)) / 127.0).astype(np.float32)
        scale[scale == 0] = 1.0
        quant = np.clip(np.round(weight / scale[None, :, None]), -127, 127).astype(np.int8)
        name = init.name
        graph.initializer.remove(init)
        graph.initializer.extend([
            numpy_helper.from_array(quant, f"{name}_q"),
            numpy_helper.from_array(scale, f"{name}_s"),
            numpy_helper.from_array(np.zeros(len(scale), np.int8), f"{name}_z"),
        ])
        dequant_nodes.append(
            helper.make_node("DequantizeLinear", [f"{name}_q", f"{name}_s", f"{name}_z"], [name], axis=HIDDEN_AXIS)
        )
    if not dequant_nodes:
        raise SystemExit("No FP32 GRU weights found; nothing to do.")
    nodes = list(graph.node)
    del graph.node[:]
    graph.node.extend(dequant_nodes + nodes)
    onnx.checker.check_model(model)
    onnx.save(model, dst)
    print(f"{os.path.getsize(src)} -> {os.path.getsize(dst)} bytes")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
