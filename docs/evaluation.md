## M4.6.5a — Local LLM Benchmarking and Evaluation

### Objective

Evaluate locally hosted language models for automated educational
content review across mathematics and science lessons.

The benchmark measures inference performance, instructional reliability,
and resource efficiency before integrating an AI reviewer into the
lesson production pipeline.

### Environment

| Component | Specification |
|---|---|
| Hardware | Dell 16 Plus DB16255 |
| Processor | AMD Ryzen AI 7 350 |
| Memory | 31 GB |
| GPU | AMD Radeon 860M |
| Operating System | Windows + WSL2 Ubuntu 26.04 |
| Inference Engine | Ollama |
| Models | Qwen3 4B and Qwen3 8B |
| API Cost | $0 — local inference |

### Evaluation Methodology

Both models receive identical prompts, reference material,
generation settings, and evaluation criteria.

- 12 evaluation categories.
- One warm-up run per model and test case.
- Three measured repetitions per test case.
- Minimum of 72 measured inference requests.
- Structured JSON responses.
- Deterministic scoring where applicable.
- Human evaluation for subjective instructional quality.

### Performance Metrics

| Metric | Purpose |
|---|---|
| Model load time | Cold-start overhead |
| Time to first token (TTFT) | Initial response latency |
| Tokens per second (TPS) | Generation throughput |
| End-to-end latency | Total request duration |
| Memory utilization | Runtime memory requirements |
| CPU/GPU utilization | Hardware resource consumption |

### Quality Metrics

- Mathematical and scientific error detection.
- Precision, recall, and F1 score.
- False-positive and false-negative rates.
- Detection of unsupported claims and fabricated references.
- Instructional clarity and unnecessary repetition.
- Structured JSON compliance.
- Appropriate abstention when evidence is insufficient.

### Benchmark Results

| Metric | Qwen3 4B | Qwen3 8B |
|---|---:|---:|
| Model load time | TBD | TBD |
| TTFT | TBD | TBD |
| Tokens/sec | TBD | TBD |
| Median latency (P50) | TBD | TBD |
| Tail latency (P95) | TBD | TBD |
| Peak memory usage | TBD | TBD |
| Precision | TBD | TBD |
| Recall | TBD | TBD |
| F1 score | TBD | TBD |
| JSON compliance | TBD | TBD |

### Model Selection Criteria

Prioritize educational correctness, evidence adherence,
and reliability, followed by inference latency and resource efficiency.

AI-generated recommendations remain subject to deterministic
validation and human approval.

### Engineering Skills Demonstrated

- Local LLM deployment and inference.
- Reproducible benchmarking.
- Inference performance profiling.
- Evaluation dataset design.
- Structured output validation.
- Hallucination detection.
- Model selection based on measured trade-offs.

**Status:** Benchmark implementation planned.
