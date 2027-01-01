# Visual Learning Platform

A Next.js and TypeScript app for exploring math and physical science through interactive models and narrated animations. Learners can step through a problem, experiment with forces, or pause a captioned video to discuss what they saw.

## Run locally

Use Node.js 22.18+ and npm. From the repository root, run

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) for Forces and Motion. The repository includes the videos, posters, and English captions in [public/videos](public/videos). You can run the app and play existing lessons without Python, model downloads, or an API key.

## Explore the lessons

| Local route | What to try |
| --- | --- |
| [Forces and Motion](http://localhost:3000/) and [Forces](http://localhost:3000/forces) | Explore how forces affect motion. |
| [Equivalent fractions](http://localhost:3000/math/equivalent-fractions) | Compare equal portions of a pizza cut into different numbers of slices. |
| [Adding fractions](http://localhost:3000/math/adding-fractions) | Combine half a liter and a quarter liter using measuring containers. |
| [Linear functions](http://localhost:3000/math/linear-functions) | Explore a linear relationship on a graph. |
| [Narrated equivalent fractions](http://localhost:3000/math/visual/equivalent-fractions) | Watch the pizza lesson with captions. |
| [States of matter](http://localhost:3000/science/visual/states-of-matter) and [Kinetic molecular theory](http://localhost:3000/science/visual/kinetic-molecular-theory) | Preview how particle arrangements and motion change with heating and cooling. |
| [Visual lesson catalog](http://localhost:3000/visual) | Browse approved videos. The catalog can be empty while lessons are in review. |

## Architecture

Next.js serves two kinds of lessons. React draws interactive models as learners change the inputs. For narrated lessons, a separate Python build creates the video, poster, and captions before anyone opens the page.

```mermaid
flowchart TD
    subgraph production["Offline video production"]
        brief["Curriculum and references"] -->|Author| spec["Storyboard JSON and Python scene"]
        spec --> render["Validate and render with Manim, Kokoro and FFmpeg"]
        render --> files["public/videos · MP4, JPG and WebVTT"]
        render --> register["Register the rendered revision"]
        approvals["Human review · approvals.json"] --> register
        register --> catalog["visual-catalog.json"]
    end

    subgraph server["Next.js App Router"]
        data["Interactive lesson JSON"] --> loader["loadLesson · Zod validation"]
        loader --> pages["Math and forces pages"]
        catalog -->|Approved only| published["Visual lesson pages"]
        catalog -->|Draft or approved| preview["Review and science previews"]
    end

    subgraph browser["React in the browser"]
        pages --> interactive["LessonPlayer"]
        interactive --> models["Interactive models and assessments"]
        published --> video["VisualLessonPlayer"]
        preview --> video
        files --> video
        video --> playback["Native playback and captions"]
    end
```

The [equivalent fractions video](app/math/visual/equivalent-fractions/page.tsx) loads its lesson JSON directly. Other narrated lessons use the [catalog](lib/visualCatalog.ts), which filters approved revisions for the public listing.

## Work on a lesson

**Interactive lessons** pair JSON in [lessons](lessons) with React components in [components](components). Start with the corresponding route in [app](app) to see which player and data it uses. The [lib](lib) directory contains schema validation, math and motion calculations, and explanation logic. See [lesson-wording.md](lesson-wording.md) for lesson copy.

**Narrated lessons** use a storyboard and narration in `lessons/<id>-video.json` and a Manim scene in [animations](animations). For example, to work on the water problem, print its authoring brief first.

```bash
npm run visual:brief -- adding-fractions
```

Compare [the curriculum input](curriculum/adding-fractions.json), [the storyboard](lessons/adding-fractions-video.json), and [the animation](animations/adding_fractions.py). Follow the [renderer setup guide](animations/README.md) for Python, Manim, FFmpeg, and local speech synthesis. Then render the lesson with

```bash
npm run visual:build -- adding-fractions
```

Open the [review page](http://localhost:3000/review/visual/adding-fractions) to check timing, captions, sources, and answers. A human reviewer records the exact revision in [curriculum/approvals.json](curriculum/approvals.json). Rebuild to register approval. The build generates `lessons/visual-catalog.json` and returns changed revisions to draft.

**Drafts are accessible by direct URL.** Keep unpublished content on the review machine. The catalog filter only controls which lessons appear in the approved listing and at `/visual/<id>`.

## Plan a curriculum unit

The curriculum scripts require Bash and Python 3 with PyYAML. On WSL2 Ubuntu, install PyYAML for the system interpreter with `sudo apt update && sudo apt install python3-yaml`, then verify it with `python3 -c 'import yaml; print(yaml.__version__)'`. Pass the curriculum filename without its extension from [curriculum/science/grade8](curriculum/science/grade8). For example, to validate the unit, inspect planned work, and check lesson status, run

```bash
npm run curriculum:validate -- matter-and-energy
npm run curriculum:plan -- matter-and-energy
npm run curriculum:status -- matter-and-energy
```

## Check and build the app

| Command | Purpose |
| --- | --- |
| `npm run lint` | Check formatting and lint rules with Biome. |
| `npx tsc --noEmit` | Type-check the project. |
| `npm test` | Compile test dependencies and run the math, explanations, forces, navigation, video, production, and curriculum suites. |
| `npm run build` | Create a production build of the web app. |
| `npm start` | Serve the production build locally. |

## AI Evaluation and Benchmarking

The platform evaluates locally hosted language models for
automated educational content review.

The evaluation covers inference performance, resource
utilization, mathematical and scientific correctness,
hallucination detection, and instructional quality.

See [Model Evaluation and Benchmarking](docs/evaluation.md)
for methodology, datasets, metrics, and results.

## License

[Apache License 2.0](LICENSE) · [Notices](NOTICE)
