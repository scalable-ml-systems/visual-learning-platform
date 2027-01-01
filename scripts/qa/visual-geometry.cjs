const math = require("./mathematical-validation.cjs");

const ELEMENTS = {
  hydrogen: ["H", 1],
  helium: ["He", 2],
  lithium: ["Li", 3],
  beryllium: ["Be", 4],
  boron: ["B", 5],
  carbon: ["C", 6],
  nitrogen: ["N", 7],
  oxygen: ["O", 8],
  fluorine: ["F", 9],
  neon: ["Ne", 10],
  sodium: ["Na", 11],
  magnesium: ["Mg", 12],
  aluminum: ["Al", 13],
  silicon: ["Si", 14],
  phosphorus: ["P", 15],
  sulfur: ["S", 16],
  chlorine: ["Cl", 17],
  argon: ["Ar", 18],
  potassium: ["K", 19],
  calcium: ["Ca", 20],
};

function result(status, reason, data = {}) {
  return { status, reason, ...data };
}

function near(left, right, tolerance = 1e-6) {
  return Math.abs(left - right) <= tolerance;
}

function validateGeometry(lesson, source = "") {
  const geometry = lesson.visualGeometry;
  if (!geometry?.length)
    return [
      result(
        "UNCHECKED",
        "No structured visual geometry is available; inspect the rendered frame evidence.",
        { ruleId: "missing-visual-geometry", sourceLevel: "metadata" },
      ),
    ];

  return geometry.map((item) => {
    const evidenceParts = item.sourceEvidence.split(/\s+\|\s+/);
    const evidencePresent = evidenceParts.every((part) =>
      source.includes(part),
    );
    let checked;
    switch (item.kind) {
      case "equal-unit-size": {
        const equal = item.dimensions.every((dimension) =>
          near(dimension, item.dimensions[0]),
        );
        checked = result(
          equal ? "PASSED" : "ERROR",
          equal
            ? `All ${item.dimensions.length} ${item.unit} unit dimensions are equal in structured source metadata.`
            : `${item.unit} units have unequal visual dimensions: ${item.dimensions.join(", ")}.`,
          { observedDimensions: item.dimensions },
        );
        break;
      }
      case "fraction-model": {
        const fraction = math.validateVisualFractionModel({
          partitionCount: item.partitionCount,
          equalUnitCount: item.equalUnitCount,
          shadedCount: item.shadedCount,
          expectedShadedFraction: item.expectedFraction,
        });
        checked = result(
          fraction.valid ? "PASSED" : "ERROR",
          fraction.valid
            ? "Fraction partitions and shaded proportion agree."
            : fraction.error,
        );
        break;
      }
      case "ratio-scale": {
        const ratio = math.validateVisualRatioScale(item.before, item.after);
        const scaled =
          near(item.before[0] * item.scaleFactor, item.after[0]) &&
          near(item.before[1] * item.scaleFactor, item.after[1]);
        const valid = ratio.valid && scaled;
        checked = result(
          valid ? "PASSED" : "ERROR",
          valid
            ? `Displayed ratio ${item.before.join(":")} scales by ${item.scaleFactor} to ${item.after.join(":")}.`
            : (ratio.error ??
                "Displayed quantities do not match the stated scale factor."),
        );
        break;
      }
      case "container-fill": {
        const fill = math.validateMeasurementFill(item);
        checked = result(
          fill.valid ? "PASSED" : "ERROR",
          fill.valid
            ? "Fill fraction matches amount divided by capacity."
            : fill.error,
        );
        break;
      }
      case "graph": {
        const graph = math.validateGraphCoordinates({
          points: item.points,
          xUnitsPerGrid: item.xUnitsPerGrid,
          yUnitsPerGrid: item.yUnitsPerGrid,
        });
        checked = result(
          graph.valid ? "PASSED" : "ERROR",
          graph.valid
            ? "Structured graph points match their axis scales."
            : graph.error,
        );
        break;
      }
      case "particle-model": {
        const first = item.particles[0];
        const consistent = item.particles.every(
          (particle) =>
            particle.identity === first.identity &&
            particle.count === first.count &&
            near(particle.size, first.size),
        );
        checked = result(
          consistent ? "PASSED" : "ERROR",
          consistent
            ? `The ${item.illustrativeModelNote} preserves particle identity, count, and size across states.`
            : "Particle identity, count, or size changes across the compared state models.",
        );
        break;
      }
      case "energy-arrow": {
        const aligned = item.expectedDirection === item.observedDirection;
        checked = result(
          aligned ? "PASSED" : "ERROR",
          aligned
            ? `The energy arrow points ${item.observedDirection}, matching the structured expectation.`
            : `The energy arrow points ${item.observedDirection}; expected ${item.expectedDirection}.`,
        );
        break;
      }
      case "atomic-identity": {
        const expected = ELEMENTS[item.element.toLowerCase()];
        const aligned =
          expected &&
          expected[0] === item.symbol &&
          expected[1] === item.atomicNumber;
        checked = expected
          ? result(
              aligned ? "PASSED" : "ERROR",
              aligned
                ? `${item.element} symbol and atomic number match the local periodic-table reference map.`
                : `${item.element} should use ${expected[0]} and atomic number ${expected[1]}.`,
            )
          : result(
              "UNCHECKED",
              `No local periodic-table reference is configured for ${item.element}.`,
            );
        break;
      }
      case "force-vector": {
        const aligned =
          near(item.expectedAngleDegrees, item.observedAngleDegrees) &&
          near(item.expectedMagnitude, item.observedMagnitude);
        checked = result(
          aligned ? "PASSED" : "ERROR",
          aligned
            ? "The structured force-vector angle and magnitude match the expected values."
            : "The structured force-vector direction or relative magnitude conflicts with its expected value.",
        );
        break;
      }
      default:
        checked = result(
          "UNCHECKED",
          `No validator exists for visual geometry kind ${item.kind}.`,
        );
    }
    if (!evidencePresent)
      return result(
        "REVIEW",
        "Declared source evidence could not be matched to the Manim source; inspect the source-to-model mapping.",
        {
          ruleId: item.kind,
          geometryId: item.id,
          sourceLevel: "metadata",
          check: checked,
        },
      );
    return {
      ...checked,
      ruleId: item.kind,
      geometryId: item.id,
      sourceLevel: "metadata-and-source",
      sourceEvidence: item.sourceEvidence,
    };
  });
}

module.exports = { validateGeometry, near, ELEMENTS };
