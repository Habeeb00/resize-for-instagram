"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
// Show the UI.
figma.showUI(__html__);
// Set the size of the plugin window.
figma.ui.resize(300, 500);
// Fine-tuned scaling parameters for Instagram conversions
const INSTAGRAM_SCALING = {
    custom: {
        textScaleUp: 0.8,
        textScaleDown: 0.6,
        groupScaleUp: 1.1,
        groupScaleDown: 0.9,
        imageScaling: "fit",
    },
    "instagram-square": {
        textScaleUp: 0.75, // More conservative for square format
        textScaleDown: 0.65,
        groupScaleUp: 1.05, // Subtle group scaling
        groupScaleDown: 0.95,
        imageScaling: "fill",
    },
    "instagram-story": {
        textScaleUp: 0.9, // More aggressive for vertical stories
        textScaleDown: 0.5,
        groupScaleUp: 1.2, // Larger groups for story format
        groupScaleDown: 0.8,
        imageScaling: "fill",
    },
    "instagram-portrait": {
        textScaleUp: 0.85, // Balanced for portrait
        textScaleDown: 0.6,
        groupScaleUp: 1.15,
        groupScaleDown: 0.85,
        imageScaling: "fit",
    },
};
// Analyze all images in the original frame before any resizing occurs
function analyzeAllImagesInFrame(frame) {
    const imageAnalysisResults = new Map();
    // Recursively find all nodes with image fills
    function analyzeNode(node) {
        if ("fills" in node && Array.isArray(node.fills)) {
            for (const fill of node.fills) {
                if (fill.type === "IMAGE" && fill.imageHash) {
                    // Check the original scaleMode to determine how to handle in resized frame
                    const originalScaleMode = fill.scaleMode || "FIT"; // Default to FIT if not set
                    const usesFillMode = originalScaleMode === "FILL";
                    imageAnalysisResults.set(fill.imageHash, {
                        usesFillMode: usesFillMode,
                        originalScaleMode: originalScaleMode,
                    });
                }
            }
        }
        // Recursively analyze children
        if ("children" in node) {
            for (const child of node.children) {
                analyzeNode(child);
            }
        }
    }
    analyzeNode(frame);
    return imageAnalysisResults;
}
// Analyze element positions and create zone-based layout map
function analyzeElementZones(frame) {
    const zoneInfo = [];
    const frameWidth = frame.width;
    const frameHeight = frame.height;
    function analyzeNode(node) {
        if ("x" in node && "y" in node && "width" in node && "height" in node) {
            const elementInfo = {
                id: node.id,
                name: node.name,
                node: node,
                originalX: node.x,
                originalY: node.y,
                originalWidth: node.width,
                originalHeight: node.height,
                // Calculate distances from edges
                distanceFromLeft: node.x,
                distanceFromTop: node.y,
                distanceFromRight: frameWidth - (node.x + node.width),
                distanceFromBottom: frameHeight - (node.y + node.height),
                // Calculate ratios
                leftRatio: node.x / frameWidth,
                topRatio: node.y / frameHeight,
                rightRatio: (frameWidth - (node.x + node.width)) / frameWidth,
                bottomRatio: (frameHeight - (node.y + node.height)) / frameHeight,
                // Determine zones
                horizontalZone: node.x < frameWidth * 0.33 ? "left" :
                    node.x + node.width > frameWidth * 0.66 ? "right" : "center",
                verticalZone: node.y < frameHeight * 0.33 ? "top" :
                    node.y + node.height > frameHeight * 0.66 ? "bottom" : "middle"
            };
            zoneInfo.push(elementInfo);
        }
        // Recursion removed to prevent messing with nested elements (vectors inside groups, etc.)
        // Zone-based logic only applies to direct children of the resized frame.
    }
    for (const child of frame.children) {
        analyzeNode(child);
    }
    return zoneInfo;
}
// Alternative resize method using zone-based positioning
function applyZoneBasedResize(frame, newWidth, newHeight, options, imageAnalysisResult) {
    return __awaiter(this, void 0, void 0, function* () {
        // First, analyze all element zones in the original frame
        const originalZones = analyzeElementZones(frame);
        // Store original frame dimensions
        const originalWidth = frame.width;
        const originalHeight = frame.height;
        const scaleX = newWidth / originalWidth;
        const scaleY = newHeight / originalHeight;
        // Resize the frame itself
        frame.resize(newWidth, newHeight);
        // Process each element using zone-based positioning
        for (const zoneInfo of originalZones) {
            const element = zoneInfo.node;
            // Skip if element no longer exists or is not resizable
            if (!element.parent || !("x" in element) || !("y" in element)) {
                continue;
            }
            try {
                // Calculate new position using zone-based logic
                let newX;
                let newY;
                // Determine effective scale factors based on element type
                const isGroup = element.type === "GROUP";
                const effectiveScaleX = isGroup ? Math.min(scaleX, scaleY) : scaleX;
                const effectiveScaleY = isGroup ? Math.min(scaleX, scaleY) : scaleY;
                const effectiveWidth = zoneInfo.originalWidth * effectiveScaleX;
                const effectiveHeight = zoneInfo.originalHeight * effectiveScaleY;
                // Horizontal positioning based on zone and edge distances
                switch (zoneInfo.horizontalZone) {
                    case "left":
                        // Maintain distance from left edge proportionally
                        newX = zoneInfo.leftRatio * newWidth;
                        break;
                    case "right":
                        // Maintain distance from right edge proportionally
                        newX = newWidth - (zoneInfo.rightRatio * newWidth) - effectiveWidth;
                        break;
                    case "center":
                        // Center positioning with proportional offset
                        const centerOffsetX = (zoneInfo.originalX + zoneInfo.originalWidth / 2) - (originalWidth / 2);
                        const scaledOffsetX = centerOffsetX * scaleX;
                        newX = (newWidth / 2) + scaledOffsetX - (effectiveWidth / 2);
                        break;
                }
                // Vertical positioning based on zone and edge distances
                switch (zoneInfo.verticalZone) {
                    case "top":
                        // Maintain distance from top edge proportionally
                        newY = zoneInfo.topRatio * newHeight;
                        break;
                    case "bottom":
                        // Maintain distance from bottom edge proportionally
                        newY = newHeight - (zoneInfo.bottomRatio * newHeight) - effectiveHeight;
                        break;
                    case "middle":
                        // Center positioning with proportional offset
                        const centerOffsetY = (zoneInfo.originalY + zoneInfo.originalHeight / 2) - (originalHeight / 2);
                        const scaledOffsetY = centerOffsetY * scaleY;
                        newY = (newHeight / 2) + scaledOffsetY - (effectiveHeight / 2);
                        break;
                }
                // Apply positioning
                element.x = newX;
                element.y = newY;
                // Apply resizing based on element type
                if ("resize" in element) {
                    element.resize(effectiveWidth, effectiveHeight);
                }
                // Apply text scaling if enabled
                if (options.useAdaptiveText && element.type === "TEXT") {
                    if (element.fontName !== figma.mixed) {
                        yield figma.loadFontAsync(element.fontName);
                        if (element.fontSize !== figma.mixed) {
                            const avgScale = (scaleX + scaleY) / 2;
                            const fontScale = avgScale > 1.0 ? avgScale * 0.7 : Math.max(0.7, avgScale * 0.9);
                            const newFontSize = Math.max(8, element.fontSize * fontScale);
                            element.fontSize = newFontSize;
                        }
                    }
                }
                // Apply image processing if enabled
                if (options.useContentAwareImages && imageAnalysisResult &&
                    "fills" in element && Array.isArray(element.fills)) {
                    const newFills = JSON.parse(JSON.stringify(element.fills));
                    let fillsModified = false;
                    for (const fill of newFills) {
                        if (fill.type === "IMAGE" && fill.imageHash) {
                            const analysisResult = imageAnalysisResult.get(fill.imageHash);
                            if (analysisResult) {
                                const targetScaleMode = analysisResult.usesFillMode ? "FILL" : "FIT";
                                if (fill.scaleMode !== targetScaleMode) {
                                    fill.scaleMode = targetScaleMode;
                                    fillsModified = true;
                                    if (targetScaleMode === "FILL") {
                                        fill.imageTransform = [[1, 0, 0], [0, 1, 0]];
                                    }
                                }
                            }
                        }
                    }
                    if (fillsModified) {
                        element.fills = newFills;
                    }
                }
                // Apply adaptive stroke scaling if enabled
                if (options.useAdaptiveStrokes &&
                    "strokeWeight" in element &&
                    typeof element.strokeWeight === "number" &&
                    element.strokeWeight > 0) {
                    const avgScale = (scaleX + scaleY) / 2;
                    // Scale stroke weight proportionally
                    const newStrokeWeight = Math.max(0.5, element.strokeWeight * avgScale);
                    // Only apply if change is significant (>10%)
                    if (Math.abs(newStrokeWeight - element.strokeWeight) > element.strokeWeight * 0.1) {
                        element.strokeWeight = newStrokeWeight;
                    }
                }
            }
            catch (error) {
                // Ignore errors
            }
        }
    });
}
// Enhanced bounds enforcement to ensure all content fits within the new frame
function enforceBoundsOnFrameChildren(frame) {
    // Enable clipping to visually confine overflow as a safety net.
    if (!frame.clipsContent) {
        frame.clipsContent = true;
    }
    for (const child of frame.children) {
        let boundsChanged = false;
        // Skip bounds enforcement for background images and FILL mode images
        let isBackgroundImage = false;
        if ("fills" in child && Array.isArray(child.fills)) {
            for (const fill of child.fills) {
                if (fill.type === "IMAGE") {
                    // Check if this is a background image (typically covers most/all of frame)
                    const coverageX = child.width / frame.width;
                    const coverageY = child.height / frame.height;
                    const isLikelyBackground = coverageX > 0.8 && coverageY > 0.8; // Covers >80% in both dimensions
                    // Also check if it uses FILL mode (should extend beyond frame)
                    const usesFillMode = fill.scaleMode === "FILL";
                    if (isLikelyBackground || usesFillMode || child.name.toLowerCase().includes("background")) {
                        isBackgroundImage = true;
                        break;
                    }
                }
            }
        }
        // Skip bounds enforcement for background images
        if (isBackgroundImage) {
            continue;
        }
        // 1) Handle oversized elements - scale them down to fit within frame
        if ("resize" in child) {
            const tooWide = child.width > frame.width * 0.95; // Leave 5% margin
            const tooTall = child.height > frame.height * 0.95; // Leave 5% margin
            if (tooWide || tooTall) {
                const scaleX = (frame.width * 0.95) / child.width;
                const scaleY = (frame.height * 0.95) / child.height;
                const scale = Math.min(scaleX, scaleY); // Use smaller scale to fit both dimensions
                if (scale < 1) {
                    child.resize(child.width * scale, child.height * scale);
                    boundsChanged = true;
                }
            }
        }
        // 2) Handle positioning - ensure element is completely within frame bounds
        let newX = child.x;
        let newY = child.y;
        // Check if element extends beyond frame boundaries
        const rightEdge = child.x + child.width;
        const bottomEdge = child.y + child.height;
        // Adjust X position if needed
        if (child.x < 0) {
            newX = 0; // Move to left edge if too far left
            boundsChanged = true;
        }
        else if (rightEdge > frame.width) {
            newX = frame.width - child.width; // Move left to fit within frame
            if (newX < 0)
                newX = 0; // Ensure we don't go negative
            boundsChanged = true;
        }
        // Adjust Y position if needed
        if (child.y < 0) {
            newY = 0; // Move to top edge if too far up
            boundsChanged = true;
        }
        else if (bottomEdge > frame.height) {
            newY = frame.height - child.height; // Move up to fit within frame
            if (newY < 0)
                newY = 0; // Ensure we don't go negative
            boundsChanged = true;
        }
        // Apply position changes
        if (boundsChanged) {
            child.x = newX;
            child.y = newY;
        }
        // 3) Recursively enforce bounds on child frames
        if (child.type === "FRAME" &&
            "children" in child &&
            child.children.length > 0) {
            enforceBoundsOnFrameChildren(child);
        }
    }
}
// Center content within the frame if there's extra space
function centerContentInFrame(frame) {
    if (frame.children.length === 0)
        return;
    // Calculate the bounding box of all content
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const child of frame.children) {
        minX = Math.min(minX, child.x);
        minY = Math.min(minY, child.y);
        maxX = Math.max(maxX, child.x + child.width);
        maxY = Math.max(maxY, child.y + child.height);
    }
    // Calculate content dimensions
    const contentWidth = maxX - minX;
    const contentHeight = maxY - minY;
    // Calculate centering offsets if content is smaller than frame
    let offsetX = 0, offsetY = 0;
    if (contentWidth < frame.width * 0.9) {
        // Only center if significantly smaller
        offsetX = (frame.width - contentWidth) / 2 - minX;
    }
    if (contentHeight < frame.height * 0.9) {
        // Only center if significantly smaller
        offsetY = (frame.height - contentHeight) / 2 - minY;
    }
    // Apply centering offsets if needed
    if (offsetX !== 0 || offsetY !== 0) {
        for (const child of frame.children) {
            child.x += offsetX;
            child.y += offsetY;
        }
    }
}
// Listen for messages from the UI.
figma.ui.onmessage = (msg) => __awaiter(void 0, void 0, void 0, function* () {
    if (msg.type === "alternative-resize-frame") {
        const selection = figma.currentPage.selection;
        if (selection.length === 1 && selection[0].type === "FRAME") {
            const originalFrame = selection[0];
            const newFrame = originalFrame.clone();
            newFrame.x = originalFrame.x + originalFrame.width + 200; // Place further away to distinguish
            const { mode, width: newWidth, height: newHeight, useAdaptiveText, useContentAwareImages, useAdaptiveStrokes, } = msg;
            // Get Instagram-specific scaling parameters
            const instagramMode = mode || "custom";
            const scalingParams = INSTAGRAM_SCALING[instagramMode];
            const resizeOptions = {
                useAdaptiveText,
                useContentAwareImages,
                useAdaptiveStrokes,
                scalingParams,
            };
            // Analyze all images in the original frame BEFORE any resizing
            let frameImageAnalysis;
            if (useContentAwareImages) {
                frameImageAnalysis = analyzeAllImagesInFrame(originalFrame);
            }
            try {
                // Use the alternative zone-based resize method
                yield applyZoneBasedResize(newFrame, newWidth, newHeight, resizeOptions, frameImageAnalysis);
                // Final positioning adjustments (but skip aggressive bounds enforcement for backgrounds)
                centerContentInFrame(newFrame);
                enforceBoundsOnFrameChildren(newFrame);
                figma.notify("Alternative resize method applied successfully!");
            }
            catch (error) {
                figma.notify("Alternative resize encountered an error.");
            }
        }
        else {
            figma.notify("Please select a single frame to resize.");
        }
    }
});
