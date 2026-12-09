namespace NeuroPath.Data.Seed;

/// <summary>Built-in quizzes. Each question lists the correct answer first; the seeder spreads it across positions.</summary>
internal static class QuizSeed
{
    internal sealed record Question(string Text, string Correct, string[] Wrong, string Explanation);

    internal sealed record Spec(string Title, string Description, int Difficulty, int TimeLimitMinutes, Question[] Questions);

    internal static readonly Spec[] All =
    {
        new("Brain Basics", "How the brain is built and what its parts do.", 1, 6, new Question[]
        {
            new("About how many neurons does the human brain have?", "About 86 billion", ["About 1 million", "About 10 billion", "About 1 trillion"],
                "Current estimates put the adult human brain at roughly 86 billion neurons."),
            new("Which structure is most important for forming new memories?", "Hippocampus", ["Cerebellum", "Brainstem", "Occipital lobe"],
                "The hippocampus helps turn new experiences into lasting memories."),
            new("What does the cerebellum mainly help with?", "Balance and coordination", ["Vision", "Language", "Smell"],
                "The cerebellum fine-tunes movement, balance and coordination."),
            new("Roughly what share of the body's energy does the brain use?", "About 20%", ["About 2%", "About 5%", "About 50%"],
                "The brain is about 2% of body weight but uses around 20% of its energy."),
            new("Which lobe mainly processes vision?", "Occipital lobe", ["Frontal lobe", "Temporal lobe", "Parietal lobe"],
                "The occipital lobe at the back of the head handles visual processing."),
            new("What is neuroplasticity?", "The brain's ability to change and form new connections", ["A disease of the nerves", "The brain's outer layer", "A type of brain scan"],
                "Neuroplasticity is why practice and learning physically reshape the brain."),
            new("What is the tiny gap between two neurons called?", "Synapse", ["Axon", "Dendrite", "Myelin"],
                "Neurons pass signals across the synapse using chemical messengers."),
            new("Which lobe is most involved in planning and decision-making?", "Frontal lobe", ["Occipital lobe", "Temporal lobe", "Parietal lobe"],
                "The frontal lobe, especially the prefrontal cortex, handles planning and self-control."),
        }),
        new("Memory & Learning", "Techniques that make studying stick.", 1, 6, new Question[]
        {
            new("What does spaced repetition mean?", "Reviewing material at increasing intervals", ["Studying everything in one long session", "Reading notes at double speed", "Learning several subjects at once"],
                "Spacing reviews out over days and weeks beats cramming for long-term memory."),
            new("About how many items can working memory hold at once?", "About 4 to 7", ["Just 1", "About 20 to 30", "There is no limit"],
                "Working memory is small: most people hold roughly 4 to 7 items at a time."),
            new("Remembering 49172280 as 4917 2280 is an example of…", "Chunking", ["Priming", "Masking", "Interference"],
                "Chunking groups items into bigger units so they take less working-memory space."),
            new("The memory palace technique links information to…", "Places along a familiar route", ["Colours of the rainbow", "Musical notes", "Random numbers"],
                "You picture items placed along a route you know well, then walk it in your mind."),
            new("Testing yourself instead of re-reading is called…", "Retrieval practice", ["Passive review", "Highlighting", "Skimming"],
                "Pulling information out of memory strengthens it more than looking at it again."),
            new("Who first described the forgetting curve?", "Hermann Ebbinghaus", ["Sigmund Freud", "Ivan Pavlov", "Jean Piaget"],
                "Ebbinghaus measured how quickly we forget in the 1880s."),
            new("When does the brain consolidate much of what you learned?", "During sleep", ["While eating", "Only while studying", "During exercise only"],
                "Sleep replays and stabilises the day's memories."),
            new("Explaining a topic in simple words, as if to a beginner, is known as…", "The Feynman technique", ["The Pomodoro technique", "Mind mapping", "The Stroop effect"],
                "If you can explain it simply, you understand it; gaps show where to study."),
        }),
        new("Sleep and the Brain", "Why sleep matters for thinking clearly.", 1, 6, new Question[]
        {
            new("How much sleep do most adults need?", "7 to 9 hours", ["4 to 5 hours", "5 to 6 hours", "11 to 12 hours"],
                "Sleep experts recommend 7 to 9 hours a night for adults."),
            new("In which sleep stage do the most vivid dreams happen?", "REM sleep", ["Light sleep", "Deep sleep", "Just before falling asleep"],
                "REM (rapid eye movement) sleep is when most vivid dreaming occurs."),
            new("Which hormone signals the body that it is time to sleep?", "Melatonin", ["Adrenaline", "Insulin", "Cortisol"],
                "Melatonin rises in the evening as it gets dark."),
            new("Which system clears waste from the brain, mostly during sleep?", "The glymphatic system", ["The limbic system", "The endocrine system", "The digestive system"],
                "The glymphatic system flushes waste products while you sleep."),
            new("Caffeine keeps you alert mainly by blocking…", "Adenosine", ["Dopamine", "Serotonin", "Oxytocin"],
                "Adenosine builds up while you are awake and makes you sleepy; caffeine blocks its receptors."),
            new("Which habit helps sleep the most?", "Keeping a regular sleep schedule", ["Scrolling on your phone in bed", "Eating a heavy meal late", "Drinking coffee in the evening"],
                "Going to bed and waking at the same times keeps your body clock steady."),
            new("How long is a refreshing power nap without grogginess?", "About 10 to 20 minutes", ["About 2 hours", "About 90 seconds", "About 3 hours"],
                "Short naps avoid deep sleep, so you wake up without feeling groggy."),
            new("Staying awake for about 24 hours affects performance roughly like…", "Being legally drunk", ["Drinking one cup of tea", "Nothing at all", "A good night's sleep"],
                "Studies found 24 hours awake impairs performance about as much as a 0.1% blood alcohol level."),
        }),
        new("Logic Puzzles", "Short puzzles that reward careful thinking.", 2, 8, new Question[]
        {
            new("All bloops are razzies and all razzies are lazzies. So all bloops are…", "Definitely lazzies", ["Definitely not lazzies", "Impossible to tell", "Only sometimes lazzies"],
                "If every bloop is a razzie and every razzie is a lazzie, every bloop must be a lazzie."),
            new("What comes next: 2, 6, 12, 20, 30, …?", "42", ["36", "40", "44"],
                "The gaps grow by 2 each time: +4, +6, +8, +10, then +12."),
            new("A bat and a ball cost $1.10 together. The bat costs $1 more than the ball. How much is the ball?", "5 cents", ["10 cents", "15 cents", "1 cent"],
                "Ball = x, bat = x + 1. Then 2x + 1 = 1.10, so x = 0.05."),
            new("5 machines make 5 widgets in 5 minutes. How long do 100 machines take to make 100 widgets?", "5 minutes", ["100 minutes", "20 minutes", "1 minute"],
                "Each machine makes one widget in 5 minutes, however many machines there are."),
            new("What comes next: 1, 1, 2, 3, 5, 8, …?", "13", ["11", "12", "16"],
                "Each number is the sum of the two before it."),
            new("Mary's father has five daughters: Nana, Nene, Nini and Nono. What is the fifth daughter's name?", "Mary", ["Nunu", "Nina", "Impossible to tell"],
                "It says Mary's father, so Mary is the fifth daughter."),
            new("Lily pads double every day and cover the whole lake on day 48. When was the lake half covered?", "Day 47", ["Day 24", "Day 36", "Day 46"],
                "They double daily, so the day before full they covered half."),
            new("Which number does not belong: 3, 5, 7, 9, 11?", "9", ["3", "7", "11"],
                "All the others are prime numbers; 9 = 3 × 3."),
        }),
        new("Quick Math", "Mental arithmetic you can do without paper.", 2, 5, new Question[]
        {
            new("What is 15% of 80?", "12", ["8", "15", "18"], "10% of 80 is 8 and 5% is 4, so 15% is 12."),
            new("What is 7 × 8?", "56", ["54", "48", "64"], "7 × 8 = 56."),
            new("What is the square root of 144?", "12", ["14", "11", "72"], "12 × 12 = 144."),
            new("What is 25 × 4 × 7?", "700", ["175", "350", "1000"], "25 × 4 = 100, and 100 × 7 = 700."),
            new("What is 1/4 + 1/2?", "3/4", ["2/6", "1/6", "2/4"], "1/2 = 2/4, so 1/4 + 2/4 = 3/4."),
            new("What is 2 to the power of 10?", "1024", ["512", "1000", "2048"], "Doubling 2 ten times gives 1024."),
            new("What is 999 + 999?", "1998", ["1898", "1988", "2000"], "Think of it as 1000 + 1000 − 2."),
            new("What is the average of 4, 8 and 15?", "9", ["8", "10", "27"], "4 + 8 + 15 = 27, and 27 ÷ 3 = 9."),
        }),
        new("Word Power", "Grow your English vocabulary.", 1, 5, new Question[]
        {
            new("Which word means the same as \"rapid\"?", "Fast", ["Slow", "Quiet", "Heavy"], "Rapid means happening quickly."),
            new("What is the opposite of \"generous\"?", "Stingy", ["Kind", "Wealthy", "Friendly"], "A stingy person is unwilling to give or share."),
            new("What does \"ephemeral\" mean?", "Lasting a very short time", ["Very large", "Extremely old", "Easy to see"], "Ephemeral things, like a soap bubble, do not last."),
            new("Which spelling is correct?", "Necessary", ["Neccessary", "Necesary", "Neccesary"], "One c, two s: necessary."),
            new("What does \"meticulous\" mean?", "Very careful about details", ["Quick and careless", "Loud and rude", "Tired and sleepy"], "A meticulous person pays close attention to every detail."),
            new("Which of these words is a noun?", "Happiness", ["Happy", "Happily", "Happier"], "Happiness names a thing (a feeling); the others describe."),
            new("What is the opposite of \"ancient\"?", "Modern", ["Old", "Historic", "Antique"], "Ancient means very old; modern means new or recent."),
            new("What does \"benevolent\" mean?", "Kind and well-meaning", ["Angry and harsh", "Shy and quiet", "Lazy and slow"], "A benevolent person wants to do good for others."),
        }),
    };
}
