package com.novastack.promptpulse.mcpserver.tools;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;

/**
 * Lightweight fuzzy matching used to suggest the closest existing name
 * when a user misspells an engineer or AI model name.
 */
final class NameSuggestion {

    private static final double MIN_SCORE = 0.35;

    private NameSuggestion() {
    }

    static String suggest(String input, List<String> candidates) {
        if (input == null || candidates == null || candidates.isEmpty()) {
            return null;
        }
        String normalizedInput = normalize(input);
        String compactInput = normalizedInput.replace(" ", "");
        if (compactInput.isEmpty()) {
            return null;
        }

        String best = null;
        double bestScore = -1;
        for (String candidate : candidates) {
            if (candidate == null || candidate.isBlank()) {
                continue;
            }
            String normalizedCandidate = normalize(candidate);
            String compactCandidate = normalizedCandidate.replace(" ", "");
            double score = score(normalizedInput, compactInput, normalizedCandidate, compactCandidate);
            if (score > bestScore) {
                bestScore = score;
                best = candidate;
            }
        }
        return bestScore >= MIN_SCORE ? best : null;
    }

    private static double score(String normalizedInput, String compactInput,
                                String normalizedCandidate, String compactCandidate) {
        double compactSimilarity = similarity(compactInput, compactCandidate);
        double tokenSimilarity = tokenSimilarity(normalizedInput, normalizedCandidate);

        double containment = 0;
        if (!compactInput.isEmpty() && !compactCandidate.isEmpty()
                && (compactCandidate.contains(compactInput) || compactInput.contains(compactCandidate))) {
            double ratio = (double) Math.min(compactInput.length(), compactCandidate.length())
                    / Math.max(compactInput.length(), compactCandidate.length());
            containment = 0.75 + 0.2 * ratio;
        }

        return Math.max(compactSimilarity, Math.max(tokenSimilarity, containment));
    }

    private static double tokenSimilarity(String left, String right) {
        String[] leftTokens = left.split(" ");
        String[] rightTokens = right.split(" ");
        if (leftTokens.length == 0 || rightTokens.length == 0) {
            return 0;
        }
        double total = 0;
        for (String leftToken : leftTokens) {
            double best = 0;
            for (String rightToken : rightTokens) {
                best = Math.max(best, similarity(leftToken, rightToken));
            }
            total += best;
        }
        return total / leftTokens.length;
    }

    private static double similarity(String left, String right) {
        if (left.equals(right)) {
            return 1.0;
        }
        int maxLength = Math.max(left.length(), right.length());
        if (maxLength == 0) {
            return 1.0;
        }
        int distance = levenshtein(left, right);
        return 1.0 - ((double) distance / maxLength);
    }

    private static int levenshtein(String left, String right) {
        int[] previous = new int[right.length() + 1];
        int[] current = new int[right.length() + 1];
        for (int j = 0; j <= right.length(); j++) {
            previous[j] = j;
        }
        for (int i = 1; i <= left.length(); i++) {
            current[0] = i;
            for (int j = 1; j <= right.length(); j++) {
                int cost = left.charAt(i - 1) == right.charAt(j - 1) ? 0 : 1;
                current[j] = Math.min(
                        Math.min(current[j - 1] + 1, previous[j] + 1),
                        previous[j - 1] + cost
                );
            }
            int[] swap = previous;
            previous = current;
            current = swap;
        }
        return previous[right.length()];
    }

    private static String normalize(String value) {
        String decomposed = Normalizer.normalize(value, Normalizer.Form.NFD);
        return decomposed.replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", " ")
                .trim()
                .replaceAll("\\s+", " ");
    }
}
