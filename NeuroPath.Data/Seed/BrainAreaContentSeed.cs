namespace NeuroPath.Data.Seed;

/// <summary>
/// Built-in content for the brain-area pages: brain regions, a longer explanation for each area,
/// and which cognitive skills, neurotransmitters and regions belong to it. Matched by name.
/// </summary>
internal static class BrainAreaContentSeed
{
    internal sealed record Region(string Name, string LatinName, string Description, string Functions);

    internal sealed record Area(
        string Name,
        string ScientificDescription,
        (string Skill, int Contribution)[] Skills,
        (string Neurotransmitter, string Role)[] Neurotransmitters,
        (string Region, int Strength)[] Regions);

    internal static readonly Region[] Regions =
    {
        new("Prefrontal Cortex", "Cortex praefrontalis",
            "The front part of the frontal lobe, the brain's planning and control centre.",
            "Planning, working memory, decision-making, impulse control"),
        new("Hippocampus", "Hippocampus",
            "A curved structure deep in the temporal lobe, named after its seahorse shape.",
            "Forming new memories, spatial navigation"),
        new("Temporal Lobe", "Lobus temporalis",
            "The lobe at the side of the head, just above the ears.",
            "Long-term and semantic memory, hearing, understanding language"),
        new("Parietal Lobe", "Lobus parietalis",
            "The lobe at the top and back of the head, behind the frontal lobe.",
            "Spatial attention, numbers and quantities, combining sensory information"),
        new("Anterior Cingulate Cortex", "Cortex cingularis anterior",
            "A band of cortex on the inner surface of the frontal lobe, wrapped around the corpus callosum.",
            "Noticing errors and conflicts, controlling attention, regulating emotions"),
        new("Thalamus", "Thalamus",
            "A pair of egg-shaped structures in the centre of the brain.",
            "Relaying and filtering sensory information, alertness"),
        new("Broca's Area", "Area Broca",
            "A region of the left frontal lobe in most people.",
            "Speech production, grammar"),
        new("Wernicke's Area", "Area Wernicke",
            "A region of the left temporal lobe in most people.",
            "Understanding spoken and written words"),
        new("Basal Ganglia", "Nuclei basales",
            "A group of nuclei deep inside the brain, below the cortex.",
            "Selecting and starting actions, habits, holding back responses"),
        new("Cerebellum", "Cerebellum",
            "The 'little brain' at the back of the head, below the cerebrum.",
            "Coordination, timing, fine-tuning movements and thoughts"),
        new("Amygdala", "Corpus amygdaloideum",
            "Two almond-shaped clusters deep in the temporal lobes.",
            "Detecting emotionally important events, fear, emotional memory"),
        new("Insula", "Insula",
            "A fold of cortex hidden deep between the frontal and temporal lobes.",
            "Awareness of bodily feelings, emotions, empathy"),
    };

    /// <summary>Chemical formulas shown on neurotransmitter cards; only filled in where empty.</summary>
    internal static readonly (string Name, string Formula)[] Formulas =
    {
        ("Dopamine", "C8H11NO2"),
        ("Serotonin", "C10H12N2O"),
        ("Norepinephrine", "C8H11NO3"),
        ("Acetylcholine", "C7H16NO2+"),
        ("GABA", "C4H9NO2"),
        ("Glutamate", "C5H9NO4"),
    };

    internal static readonly Area[] Areas =
    {
        new("Memory",
            "Memory relies on a network rather than a single spot. The hippocampus binds new experiences into lasting memories, which are then gradually stored across the cortex, especially in the temporal lobes. Working memory, holding a few items in mind for a few seconds, depends mainly on the prefrontal cortex.\n\nRepetition, spaced practice and sleep all help new memories stick.",
            [("Working Memory", 5), ("Long-term Memory", 5), ("Pattern Recognition", 2)],
            [("Acetylcholine", "Helps the hippocampus encode new memories"),
             ("Glutamate", "Strengthens the connections between neurons during learning"),
             ("Dopamine", "Marks important or rewarding events as worth remembering")],
            [("Hippocampus", 5), ("Prefrontal Cortex", 4), ("Temporal Lobe", 4)]),

        new("Logic",
            "Logical and numerical reasoning draws on a fronto-parietal network. The prefrontal cortex holds rules and intermediate steps in mind, while the parietal lobe handles quantities, comparisons and spatial relations.\n\nWith practice, common reasoning steps become faster and take less effort.",
            [("Logical Reasoning", 5), ("Pattern Recognition", 4), ("Working Memory", 3), ("Decision Making", 3)],
            [("Dopamine", "Supports working memory and goal-directed thinking in the prefrontal cortex"),
             ("Glutamate", "Carries the fast signals between the frontal and parietal lobes")],
            [("Prefrontal Cortex", 5), ("Parietal Lobe", 4)]),

        new("Attention",
            "Attention is run by networks that keep you alert, turn you towards what matters and settle conflicts between competing signals. The prefrontal and parietal cortex steer your focus, the anterior cingulate cortex notices conflicts and mistakes (as in Stroop-style tasks like Color Clash), and the thalamus filters incoming sensory information.",
            [("Selective Attention", 5), ("Divided Attention", 4), ("Mental Flexibility", 3), ("Visual Processing", 3)],
            [("Norepinephrine", "Keeps you alert and helps you stay focused"),
             ("Acetylcholine", "Sharpens the processing of whatever you are paying attention to"),
             ("Dopamine", "Keeps attention on goals and rewards")],
            [("Prefrontal Cortex", 5), ("Anterior Cingulate Cortex", 5), ("Parietal Lobe", 4), ("Thalamus", 3)]),

        new("Creativity",
            "Creative thinking comes from two networks working together: one generates spontaneous ideas and associations (it is most active when the mind wanders), and the prefrontal control network evaluates and refines them. Mental flexibility, switching between ideas and points of view, is a central ingredient.",
            [("Mental Flexibility", 5), ("Pattern Recognition", 3), ("Verbal Fluency", 3), ("Spatial Reasoning", 2)],
            [("Dopamine", "Drives curiosity and the urge to explore new ideas"),
             ("Serotonin", "A good mood is linked to looser, more flexible thinking")],
            [("Prefrontal Cortex", 4), ("Temporal Lobe", 3)]),

        new("Language",
            "In most people language is handled mainly by the left hemisphere. Broca's area in the frontal lobe supports speaking and grammar, Wernicke's area in the temporal lobe supports understanding words, and a bundle of nerve fibres (the arcuate fasciculus) connects the two. Knowledge of word meanings is stored widely across the temporal lobes.",
            [("Verbal Fluency", 5), ("Long-term Memory", 3), ("Working Memory", 3), ("Pattern Recognition", 2)],
            [("Glutamate", "Carries the fast signals in the language network"),
             ("Acetylcholine", "Supports learning new words")],
            [("Broca's Area", 5), ("Wernicke's Area", 5), ("Temporal Lobe", 4)]),

        new("Processing Speed",
            "Processing speed is how quickly you take in information, decide and respond. Insulated (myelinated) nerve pathways carry signals quickly between regions, the basal ganglia select and launch a response, and the cerebellum fine-tunes the timing.\n\nProcessing speed slows down naturally with age, but it responds well to practice.",
            [("Reaction Time", 5), ("Visual Processing", 4), ("Selective Attention", 3), ("Decision Making", 2)],
            [("Norepinephrine", "Keeps you ready to respond"),
             ("Dopamine", "Helps the basal ganglia pick and start the right response quickly")],
            [("Basal Ganglia", 4), ("Cerebellum", 4), ("Thalamus", 3), ("Prefrontal Cortex", 3)]),

        new("Emotional Intelligence",
            "Recognising and managing emotions involves the amygdala, which quickly flags emotionally important events; the insula, which tracks how your body feels; and the prefrontal cortex, which can reappraise a situation and calm an emotional reaction.\n\nNaming your feelings and practising mindfulness both strengthen this regulation.",
            [("Decision Making", 4), ("Mental Flexibility", 3)],
            [("Serotonin", "Helps keep your mood steady"),
             ("GABA", "Calms overactive circuits and lowers anxiety"),
             ("Endorphins", "Ease stress and support social bonding")],
            [("Amygdala", 5), ("Prefrontal Cortex", 4), ("Insula", 4), ("Anterior Cingulate Cortex", 3)]),

        new("Problem Solving",
            "Solving a problem means breaking it into steps, keeping them in working memory, trying a strategy and switching when it fails. The prefrontal cortex plans and monitors progress, the parietal lobe holds spatial and numerical information, and the anterior cingulate cortex signals when a strategy is not working.",
            [("Decision Making", 5), ("Logical Reasoning", 4), ("Spatial Reasoning", 4), ("Mental Flexibility", 4), ("Working Memory", 3)],
            [("Dopamine", "Keeps you motivated to try another strategy"),
             ("Norepinephrine", "Keeps you engaged when a problem gets hard")],
            [("Prefrontal Cortex", 5), ("Parietal Lobe", 4), ("Anterior Cingulate Cortex", 3)]),
    };
}
